CREATE OR REPLACE FUNCTION public._refund_line_item(p_item_id uuid, p_reason text, p_qty int, p_actor text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  it record; inv record; v_qty int; v_prev int; v_rem int; v_rq int; v_full boolean;
  v_disc numeric; v_factor numeric; v_amt numeric; v_item_amt numeric; v_tax_amt numeric;
  v_name text; v_any_left boolean; v_total numeric; v_tax numeric; v_sub numeric; v_paid numeric;
  v_is_grading boolean; v_is_lesson boolean; reg record;
BEGIN
  SELECT ii.*, p.name AS pname, p.is_lesson AS plesson, lower(coalesce(pc.name,'')) AS cat
    INTO it FROM invoice_items ii LEFT JOIN products p ON p.id=ii.product_id
    LEFT JOIN product_categories pc ON pc.id=p.category_id WHERE ii.id=p_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice item not found'; END IF;
  SELECT * INTO inv FROM invoices WHERE id=it.invoice_id FOR UPDATE;
  v_qty := greatest(1, coalesce(it.quantity,1)::int);
  v_prev := coalesce((it.metadata->>'refunded_quantity')::int, 0);
  IF (it.metadata->>'refunded')='true' OR v_prev >= v_qty THEN RAISE EXCEPTION 'This item has already been refunded'; END IF;
  v_rem := v_qty - v_prev;
  v_rq := least(greatest(1, coalesce(p_qty, v_rem)), v_rem);
  v_full := (v_prev + v_rq) >= v_qty;
  v_name := coalesce(it.pname, it.description);
  SELECT coalesce(sum(total_amount),0) INTO v_disc FROM invoice_items
   WHERE invoice_id=it.invoice_id AND metadata->>'discount_for_item'=it.id::text AND coalesce(metadata->>'refunded','')<>'true';
  v_factor := CASE WHEN it.total_amount > 0 THEN greatest(0,(it.total_amount+v_disc)/it.total_amount) ELSE 1 END;
  v_amt := round(((it.total_amount*v_factor + it.tax_amount)/v_qty)*v_rq, 2);
  v_item_amt := round(((it.total_amount*v_factor)/v_qty)*v_rq, 2);
  v_tax_amt := round((it.tax_amount/v_qty)*v_rq, 2);
  INSERT INTO student_credits(student_id, amount, type, reference_id, description)
  VALUES (inv.student_id, v_amt, 'item_refund', p_item_id,
    'Refund for '||v_name||CASE WHEN v_rq<v_qty THEN ' (×'||v_rq||' of '||v_qty||')' ELSE '' END||' from Invoice #'||inv.invoice_number);
  IF v_full THEN
    UPDATE invoice_items SET metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('refunded',true,'refunded_at',now())
     WHERE invoice_id=it.invoice_id AND metadata->>'discount_for_item'=it.id::text AND coalesce(metadata->>'refunded','')<>'true';
    UPDATE entitlements SET is_active=false, notes='Deactivated - item refunded: '||coalesce(p_reason,'')
     WHERE source_id=p_item_id AND source_type='invoice_item';
  END IF;
  UPDATE invoice_items SET metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('refunded',v_full,'refunded_quantity',v_prev+v_rq,'refund_reason',p_reason,'refunded_at',now())
   WHERE id=p_item_id;
  IF v_full THEN
    v_is_grading := it.cat='grading'; v_is_lesson := coalesce(it.plesson,false);
    IF v_is_grading THEN
      FOR reg IN SELECT id, result FROM grading_registrations WHERE invoice_item_id=p_item_id LOOP
        IF EXISTS (SELECT 1 FROM invoice_items x JOIN products p ON p.id=x.product_id WHERE x.invoice_id=it.invoice_id AND x.id<>p_item_id AND p.is_lesson AND coalesce(x.metadata->>'refunded','')<>'true') THEN
          UPDATE grading_registrations SET ready_for_grading=false, grading_slot_id=null, invoice_item_id=null WHERE id=reg.id;
        ELSIF reg.result IS NULL THEN DELETE FROM grading_registrations WHERE id=reg.id; END IF;
      END LOOP;
    END IF;
    IF v_is_lesson AND NOT EXISTS (SELECT 1 FROM invoice_items x JOIN products p ON p.id=x.product_id WHERE x.invoice_id=it.invoice_id AND x.id<>p_item_id AND p.is_lesson AND coalesce(x.metadata->>'refunded','')<>'true') THEN
      DELETE FROM grading_registrations g USING invoice_items x
       WHERE g.invoice_item_id=x.id AND x.invoice_id=it.invoice_id AND g.student_id=inv.student_id AND g.result IS NULL
         AND (x.metadata->>'refunded')='true';
    END IF;
  END IF;
  SELECT bool_or(coalesce(metadata->>'refunded','')<>'true') INTO v_any_left FROM invoice_items WHERE invoice_id=inv.id;
  v_total := greatest(0, round(inv.total_amount - v_amt, 2));
  v_tax := CASE WHEN v_tax_amt>0 THEN greatest(0, round(inv.tax_amount - v_tax_amt,2))
                WHEN inv.total_amount>0 THEN greatest(0, round(inv.tax_amount*v_total/inv.total_amount,2)) ELSE 0 END;
  v_sub := greatest(0, round(inv.subtotal - v_item_amt, 2));
  IF NOT coalesce(v_any_left,false) THEN v_total:=0; v_tax:=0; v_sub:=0; END IF;
  v_paid := greatest(0, round(least(inv.amount_paid, v_total),2));
  UPDATE invoices SET total_amount=v_total, tax_amount=v_tax, subtotal=v_sub, amount_paid=v_paid,
    balance_due=round(v_total-v_paid,2), refunded_amount=round(coalesce(refunded_amount,0)+v_amt,2),
    status=CASE WHEN coalesce(v_any_left,false) THEN status ELSE 'cancelled' END, updated_at=now()
   WHERE id=inv.id;
  INSERT INTO invoice_change_logs(invoice_id, action, changes, changed_by_email)
  VALUES (inv.id, 'item_removed', jsonb_build_object('action','item_refund','item_description',v_name,'refund_quantity',v_rq,'refund_amount',v_amt,'reason',p_reason), p_actor);
  RETURN v_amt;
END $$;
REVOKE ALL ON FUNCTION public._refund_line_item(uuid,text,int,text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_invoice_item_refund_decide(p_password text, p_id uuid, p_approve boolean, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; v_id text; v_total numeric := 0;
BEGIN
  PERFORM _access_require_all(p_password);
  SELECT * INTO r FROM invoice_action_requests WHERE id=p_id AND action_type='item_refund' AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or already decided'; END IF;
  IF p_approve THEN
    FOR v_id IN SELECT jsonb_array_elements_text(CASE WHEN jsonb_array_length(coalesce(r.request_data->'item_ids','[]'::jsonb))>0 THEN r.request_data->'item_ids' ELSE jsonb_build_array(r.request_data->>'item_id') END) LOOP
      IF v_id IS NOT NULL THEN
        v_total := v_total + _refund_line_item(v_id::uuid, coalesce(r.request_data->>'reason','Approved refund'), NULLIF(r.request_data->'quantities'->>v_id,'')::int, 'access (all branches)');
      END IF;
    END LOOP;
    UPDATE invoice_action_requests SET status='approved', reviewed_at=now() WHERE id=p_id;
  ELSE
    UPDATE invoice_action_requests SET status='rejected', reviewed_at=now(), rejection_reason=p_reason WHERE id=p_id;
  END IF;
  RETURN jsonb_build_object('refunded', v_total);
END $$;

CREATE OR REPLACE FUNCTION public.access_invoice_discount_decide(p_password text, p_id uuid, p_approve boolean, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; v_res jsonb;
BEGIN
  PERFORM _access_require_all(p_password);
  SELECT * INTO r FROM invoice_discount_approvals WHERE id=p_id AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or already decided'; END IF;
  IF p_approve THEN
    v_res := create_access_invoice(r.invoice_data || jsonb_build_object('actor', coalesce(r.requested_by_email,'access')));
    UPDATE invoice_discount_approvals SET status='approved', reviewed_at=now() WHERE id=p_id;
    RETURN v_res;
  END IF;
  UPDATE invoice_discount_approvals SET status='rejected', reviewed_at=now(), rejection_reason=p_reason WHERE id=p_id;
  RETURN '{}'::jsonb;
END $$;
GRANT EXECUTE ON FUNCTION public.access_invoice_item_refund_decide(text,uuid,boolean,text), public.access_invoice_discount_decide(text,uuid,boolean,text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_pending_approvals(p_password text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'refunds', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'student_id', r.request_data->>'student_id', 'student_name', r.student_name,
        'amount', (r.request_data->>'amount')::numeric, 'reason', r.request_data->>'reason',
        'requested_by', r.requested_by_email, 'created_at', r.created_at) ORDER BY r.created_at)
      FROM invoice_action_requests r WHERE r.action_type='credit_refund' AND r.status='pending'), '[]'::jsonb),
    'deletions', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', d.id, 'invoice_id', d.invoice_id, 'invoice_number', i.invoice_number,
        'student_id', i.student_id, 'student_name', trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')),
        'total', i.total_amount, 'status', i.status, 'branch_name', b.name,
        'reason', d.reason, 'requested_by', d.requested_by_email, 'created_at', d.created_at) ORDER BY d.created_at)
      FROM invoice_deletion_requests d LEFT JOIN invoices i ON i.id=d.invoice_id
      LEFT JOIN students s ON s.id=i.student_id LEFT JOIN branches b ON b.id=i.branch_id
      WHERE d.status='pending'), '[]'::jsonb),
    'edits', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'invoice_id', r.invoice_id, 'invoice_number', i.invoice_number,
        'student_id', i.student_id, 'student_name', coalesce(nullif(r.student_name,''), trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,''))),
        'old_total', i.total_amount, 'new_total', (r.request_data->'editTotals'->>'total')::numeric,
        'item_count', jsonb_array_length(coalesce(r.request_data->'editItems','[]'::jsonb)),
        'note', coalesce(r.request_data->>'note', r.request_data->>'reason'),
        'requested_by', r.requested_by_email, 'created_at', r.created_at) ORDER BY r.created_at)
      FROM invoice_action_requests r LEFT JOIN invoices i ON i.id=r.invoice_id
      LEFT JOIN students s ON s.id=i.student_id
      WHERE r.action_type='adjustment' AND r.status='pending'), '[]'::jsonb),
    'item_refunds', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'invoice_id', r.invoice_id, 'invoice_number', coalesce(r.invoice_number, i.invoice_number),
        'student_id', i.student_id, 'student_name', coalesce(nullif(r.student_name,''), trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,''))),
        'items', (SELECT string_agg(coalesce(x.description,'Item'), ', ') FROM invoice_items x
                   WHERE x.id::text IN (SELECT jsonb_array_elements_text(coalesce(r.request_data->'item_ids', jsonb_build_array(r.request_data->>'item_id'))))),
        'reason', r.request_data->>'reason',
        'requested_by', r.requested_by_email, 'created_at', r.created_at) ORDER BY r.created_at)
      FROM invoice_action_requests r LEFT JOIN invoices i ON i.id=r.invoice_id
      LEFT JOIN students s ON s.id=i.student_id
      WHERE r.action_type='item_refund' AND r.status='pending'), '[]'::jsonb),
    'discounts', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', d.id, 'student_id', d.invoice_data->>'student_id', 'student_name', d.student_name, 'branch_name', d.branch_name,
        'item_count', d.item_count, 'total', d.total_amount, 'discount', d.total_discount, 'reason', d.approval_reason,
        'items', (SELECT string_agg(coalesce(e->>'description','Item')||' ×'||coalesce(e->>'quantity','1')||' $'||coalesce(e->>'total_override', e->>'unit_price'), '; ') FROM jsonb_array_elements(coalesce(d.invoice_data->'items','[]'::jsonb)) e),
        'requested_by', d.requested_by_email, 'created_at', d.created_at) ORDER BY d.created_at)
      FROM invoice_discount_approvals d WHERE d.status='pending'), '[]'::jsonb));
END $function$;