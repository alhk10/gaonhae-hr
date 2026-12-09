CREATE OR REPLACE FUNCTION public._queue_overpayment(p_invoice_id uuid, p_amount numeric, p_ref text, p_origin text, p_actor text DEFAULT NULL)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE inv invoices%ROWTYPE; v_amt numeric := round(coalesce(p_amount,0),2); v_name text;
BEGIN
  IF v_amt <= 0 THEN RETURN 0; END IF;
  SELECT * INTO inv FROM invoices WHERE id = p_invoice_id;
  IF NOT FOUND OR inv.student_id IS NULL THEN RETURN 0; END IF;
  IF EXISTS (SELECT 1 FROM invoice_action_requests WHERE action_type='overpayment_credit'
             AND request_data->>'ref' = p_ref AND status IN ('pending','approved'))
     OR EXISTS (SELECT 1 FROM student_credits WHERE type='overpayment' AND reference_id = p_ref) THEN
    RETURN 0;
  END IF;
  SELECT upper(coalesce(nullif(display_name,''), trim(coalesce(first_name,'')||' '||coalesce(last_name,'')))) INTO v_name
    FROM students WHERE id = inv.student_id;
  INSERT INTO invoice_action_requests(invoice_id, action_type, request_data, requested_by_email, invoice_number, student_name, status)
  VALUES (inv.id, 'overpayment_credit',
    jsonb_build_object('ref', p_ref, 'origin', p_origin, 'student_id', inv.student_id, 'amount', v_amt,
      'invoice_amount', inv.total_amount, 'paid_total', inv.amount_paid,
      'reason', 'Overpayment on Invoice #' || inv.invoice_number),
    coalesce(p_actor, p_origin), inv.invoice_number, v_name, 'pending');
  RETURN v_amt;
END $$;
REVOKE ALL ON FUNCTION public._queue_overpayment(uuid,numeric,text,text,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._auto_verify_invoice_payments(p_invoice_id uuid)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE inv public.invoices%ROWTYPE; v_sum numeric; v_pending int; v_over numeric;
BEGIN
  SELECT * INTO inv FROM public.invoices WHERE id = p_invoice_id;
  IF NOT FOUND OR inv.status IN ('cancelled','void','refunded','draft') THEN RETURN false; END IF;
  SELECT COALESCE(SUM(public._payment_counted_amount(p)),0),
         COUNT(*) FILTER (WHERE COALESCE(verification_status,'pending') = 'pending' AND payment_method <> 'credit')
    INTO v_sum, v_pending
    FROM public.payments p
   WHERE invoice_id = p_invoice_id AND COALESCE(verification_status,'pending') <> 'rejected';
  IF v_pending = 0 OR round(v_sum,2) < round(COALESCE(inv.total_amount,0),2) THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.payments p WHERE invoice_id = p_invoice_id
      AND COALESCE(verification_status,'pending') = 'pending' AND payment_method NOT IN ('credit','cash')
      AND (p.proof_scan_amount IS NULL OR p.proof_scan_status IS NULL)) THEN RETURN false; END IF;
  PERFORM set_config('app.auto_verify_invoice', 'on', true);
  UPDATE public.payments p
     SET amount = public._payment_counted_amount(p),
         is_verified = true, verification_status = 'verified', verified_by = 'auto_scan', verified_at = now(),
         proof_scan_details = COALESCE(p.proof_scan_details,'{}'::jsonb) || jsonb_build_object(
           'auto_verified_combined', true, 'original_amount', p.amount,
           'reason', 'All payments on invoice add up to invoice total')
   WHERE invoice_id = p_invoice_id AND COALESCE(verification_status,'pending') = 'pending' AND payment_method <> 'credit';
  PERFORM set_config('app.auto_verify_invoice', 'off', true);
  PERFORM public.recalc_invoice_from_payments(p_invoice_id);
  v_over := round(v_sum - COALESCE(inv.total_amount,0), 2);
  IF v_over > 0 THEN
    PERFORM public._queue_overpayment(p_invoice_id, v_over, 'auto-overpay:' || p_invoice_id::text, 'auto_scan');
    UPDATE public.invoices SET balance_due = 0 WHERE id = p_invoice_id AND balance_due <> 0;
  END IF;
  RETURN true;
END; $function$;

-- Invoice edits: queue the overpayment for approval instead of crediting it
CREATE OR REPLACE FUNCTION public.convert_invoice_edit_overpayment_to_credit(p_invoice_id uuid, p_actor text DEFAULT NULL::text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_inv invoices%ROWTYPE; v_over numeric;
BEGIN
  IF auth.uid() IS NOT NULL AND public.get_current_user_role() <> 'superadmin' THEN
    RAISE EXCEPTION 'Superadmin access required';
  END IF;
  SELECT * INTO v_inv FROM invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_inv.student_id IS NULL THEN RAISE EXCEPTION 'Invoice has no student'; END IF;
  v_over := round(GREATEST(COALESCE(v_inv.amount_paid,0) - COALESCE(v_inv.total_amount,0), 0), 2);
  IF v_over <= 0 THEN RETURN 0; END IF;
  v_over := _queue_overpayment(p_invoice_id, v_over, 'invoice-edit:' || p_invoice_id::text, 'invoice_edit',
    COALESCE(NULLIF(p_actor,''), auth.email(), 'superadmin'));
  UPDATE invoices SET balance_due = 0,
    status = CASE WHEN status = 'verified' THEN 'verified' ELSE 'paid' END, updated_at = now()
   WHERE id = p_invoice_id;
  RETURN v_over;
END $$;
REVOKE ALL ON FUNCTION public.convert_invoice_edit_overpayment_to_credit(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_invoice_edit_overpayment_to_credit(uuid, text) TO authenticated, service_role;

-- Siblings: same family email or phone
CREATE OR REPLACE FUNCTION public._family_student_ids(p_student_id uuid)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT o.id FROM students s JOIN students o ON o.id <> s.id
  WHERE s.id = p_student_id AND coalesce(o.status,'') <> 'withdrawn' AND (
    (nullif(lower(trim(s.email)),'') IS NOT NULL AND lower(trim(o.email)) = lower(trim(s.email)))
    OR (nullif(regexp_replace(coalesce(s.phone,''),'\D','','g'),'') IS NOT NULL
        AND regexp_replace(coalesce(o.phone,''),'\D','','g') = regexp_replace(s.phone,'\D','','g')))
$$;
REVOKE ALL ON FUNCTION public._family_student_ids(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._overpayment_targets(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r invoice_action_requests%ROWTYPE; v_sid uuid; v_ids uuid[];
BEGIN
  SELECT * INTO r FROM invoice_action_requests WHERE id = p_id AND action_type='overpayment_credit';
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  v_sid := coalesce((r.request_data->>'student_id')::uuid, (SELECT student_id FROM invoices WHERE id = r.invoice_id));
  v_ids := array_prepend(v_sid, ARRAY(SELECT _family_student_ids(v_sid)));
  RETURN jsonb_build_object(
    'students', coalesce((SELECT jsonb_agg(jsonb_build_object('id', s.id, 'is_self', s.id = v_sid,
        'name', upper(coalesce(nullif(s.display_name,''), trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')))),
        'branch_name', b.name) ORDER BY (s.id = v_sid) DESC, s.first_name)
      FROM students s LEFT JOIN branches b ON b.id::text = s.branch_id::text WHERE s.id = ANY(v_ids)), '[]'::jsonb),
    'invoices', coalesce((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'invoice_number', i.invoice_number,
        'student_id', i.student_id, 'balance_due', i.balance_due, 'total', i.total_amount, 'issue_date', i.issue_date,
        'student_name', upper(coalesce(nullif(s.display_name,''), trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,''))))) ORDER BY i.issue_date DESC)
      FROM invoices i JOIN students s ON s.id = i.student_id
      WHERE i.student_id = ANY(v_ids) AND i.id IS DISTINCT FROM r.invoice_id AND coalesce(i.balance_due,0) > 0.009
        AND i.status NOT IN ('cancelled','refunded','void')), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public._overpayment_targets(uuid) FROM PUBLIC, anon, authenticated;

-- p_action: 'credit' (to p_student_id, default the payer), 'invoice' (pay p_invoice_id, leftover = credit), 'reject'
CREATE OR REPLACE FUNCTION public._overpayment_resolve(p_id uuid, p_action text, p_student_id uuid, p_invoice_id uuid, p_reviewer text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r invoice_action_requests%ROWTYPE; v_amt numeric; v_src uuid; v_target uuid; v_ref text; v_legacy text;
  t invoices%ROWTYPE; v_apply numeric := 0; v_pay uuid; v_src_name text; v_src_inv text;
BEGIN
  SELECT * INTO r FROM invoice_action_requests WHERE id = p_id AND action_type='overpayment_credit' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF p_action = 'reject' THEN
    UPDATE invoice_action_requests SET status='rejected', reviewed_by=p_reviewer, reviewed_at=now(),
      rejection_reason=coalesce(nullif(p_reason,''),'Rejected') WHERE id=p_id;
    RETURN jsonb_build_object('action','reject');
  END IF;
  v_amt := round((r.request_data->>'amount')::numeric, 2);
  IF v_amt IS NULL OR v_amt <= 0 THEN RAISE EXCEPTION 'Request has no amount'; END IF;
  v_src := coalesce((r.request_data->>'student_id')::uuid, (SELECT student_id FROM invoices WHERE id = r.invoice_id));
  v_src_name := coalesce(r.student_name, 'student');
  v_src_inv := coalesce('Invoice #' || r.invoice_number, 'payment');
  v_ref := 'overpay-req:' || p_id::text;
  v_legacy := coalesce(r.request_data->>'ref', 'overpay:' || (r.request_data->>'row_id'));
  IF EXISTS (SELECT 1 FROM student_credits WHERE type='overpayment' AND reference_id IN (v_ref, v_legacy)) THEN
    RAISE EXCEPTION 'This overpayment was already credited';
  END IF;

  IF p_action = 'invoice' THEN
    SELECT * INTO t FROM invoices WHERE id = p_invoice_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Target invoice not found'; END IF;
    IF t.id = r.invoice_id THEN RAISE EXCEPTION 'Choose a different invoice'; END IF;
    IF t.student_id IS NULL THEN RAISE EXCEPTION 'Target invoice has no student'; END IF;
    IF t.status IN ('cancelled','refunded','void') THEN RAISE EXCEPTION 'Target invoice is %', t.status; END IF;
    v_target := t.student_id;
    v_apply := round(LEAST(v_amt, GREATEST(coalesce(t.balance_due,0),0)), 2);
  ELSIF p_action = 'credit' THEN
    v_target := coalesce(p_student_id, v_src);
  ELSE RAISE EXCEPTION 'Unknown action %', p_action; END IF;
  IF v_target IS NULL OR NOT EXISTS (SELECT 1 FROM students WHERE id = v_target) THEN RAISE EXCEPTION 'Student not found'; END IF;

  INSERT INTO student_credits(student_id, amount, type, reference_id, description, created_by)
  VALUES (v_target, v_amt, 'overpayment', v_ref,
    CASE WHEN v_target = v_src THEN 'Overpayment on ' || v_src_inv
         ELSE 'Overpayment transferred from ' || v_src_name || ' (' || v_src_inv || ')' END, p_reviewer);

  IF v_apply > 0 THEN
    INSERT INTO payments(invoice_id, payment_number, payment_method, amount, payment_date, notes, processed_by, created_by, updated_by,
      is_verified, verification_status, verified_by, verified_at, client_ref)
    VALUES (t.id, 'PAY-CR-' || to_char(now(),'YYYYMMDDHH24MISS') || '-' || substr(gen_random_uuid()::text,1,6), 'credit', v_apply, current_date,
      'Overpayment from ' || v_src_inv, p_reviewer, p_reviewer, p_reviewer, true, 'verified', p_reviewer, now(), v_ref)
    RETURNING id INTO v_pay;
    INSERT INTO student_credits(student_id, amount, type, reference_id, description, created_by)
    VALUES (v_target, -v_apply, 'credit_applied', t.id, 'Applied to ' || t.invoice_number, p_reviewer);
    INSERT INTO invoice_change_logs(invoice_id, action, changed_by_email, changes)
    VALUES (t.id, 'credit_applied', p_reviewer, jsonb_build_object('amount', v_apply, 'payment_id', v_pay, 'overpayment_request', p_id));
    PERFORM recalc_invoice_from_payments(t.id);
  END IF;

  UPDATE invoice_action_requests SET status='approved', reviewed_by=p_reviewer, reviewed_at=now(),
    request_data = request_data || jsonb_build_object('resolution', jsonb_build_object('action', p_action,
      'student_id', v_target, 'invoice_id', p_invoice_id, 'invoice_number', t.invoice_number, 'applied', v_apply,
      'credit_left', v_amt - v_apply, 'note', nullif(p_reason,'')))
   WHERE id = p_id;
  RETURN jsonb_build_object('action', p_action, 'amount', v_amt, 'applied', v_apply, 'credit_left', v_amt - v_apply,
    'invoice_number', t.invoice_number, 'student_id', v_target);
END $$;
REVOKE ALL ON FUNCTION public._overpayment_resolve(uuid,text,uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._overpayment_list()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'invoice_id', r.invoice_id, 'invoice_number', r.invoice_number,
      'student_id', coalesce((r.request_data->>'student_id')::uuid, i.student_id), 'student_name', r.student_name,
      'amount', (r.request_data->>'amount')::numeric, 'reason', r.request_data->>'reason',
      'origin', r.request_data->>'origin', 'branch_name', b.name, 'country', b.country,
      'invoice_total', i.total_amount, 'paid_total', i.amount_paid,
      'requested_by', r.requested_by_email, 'created_at', r.created_at) ORDER BY r.created_at), '[]'::jsonb)
  FROM invoice_action_requests r LEFT JOIN invoices i ON i.id = r.invoice_id
  LEFT JOIN branches b ON b.id::text = i.branch_id::text
  WHERE r.action_type='overpayment_credit' AND r.status='pending'
$$;
REVOKE ALL ON FUNCTION public._overpayment_list() FROM PUBLIC, anon, authenticated;

-- Superadmin (signed in) wrappers
CREATE OR REPLACE FUNCTION public.admin_overpayment_requests() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN IF NOT is_superadmin(auth.jwt()->>'email') THEN RAISE EXCEPTION 'Superadmin only'; END IF; RETURN _overpayment_list(); END $$;
CREATE OR REPLACE FUNCTION public.admin_overpayment_targets(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN IF NOT is_superadmin(auth.jwt()->>'email') THEN RAISE EXCEPTION 'Superadmin only'; END IF; RETURN _overpayment_targets(p_id); END $$;
CREATE OR REPLACE FUNCTION public.admin_resolve_overpayment(p_id uuid, p_action text, p_student_id uuid DEFAULT NULL, p_invoice_id uuid DEFAULT NULL, p_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN IF NOT is_superadmin(auth.jwt()->>'email') THEN RAISE EXCEPTION 'Superadmin only'; END IF;
  RETURN _overpayment_resolve(p_id, p_action, p_student_id, p_invoice_id, auth.jwt()->>'email', p_reason); END $$;
REVOKE ALL ON FUNCTION public.admin_overpayment_requests() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_overpayment_targets(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_resolve_overpayment(uuid,text,uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_overpayment_requests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_overpayment_targets(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolve_overpayment(uuid,text,uuid,uuid,text) TO authenticated;

-- /access all-branch password wrappers
CREATE OR REPLACE FUNCTION public.access_overpayment_requests(p_password text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF; RETURN _overpayment_list(); END $$;
CREATE OR REPLACE FUNCTION public.access_overpayment_targets(p_password text, p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF; RETURN _overpayment_targets(p_id); END $$;
CREATE OR REPLACE FUNCTION public.access_overpayment_decide(p_password text, p_id uuid, p_action text, p_student_id uuid DEFAULT NULL, p_invoice_id uuid DEFAULT NULL, p_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN _overpayment_resolve(p_id, p_action, p_student_id, p_invoice_id, 'access:Hp97533488', p_reason); END $$;
GRANT EXECUTE ON FUNCTION public.access_overpayment_requests(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.access_overpayment_targets(text,uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.access_overpayment_decide(text,uuid,text,uuid,uuid,text) TO anon, authenticated;

-- Legacy reviewer used by the superadmin dashboard: now superadmin-only and routed through the shared resolver
CREATE OR REPLACE FUNCTION public.review_overpayment_credit(p_request_id uuid, p_approve boolean, p_reviewer text, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT is_superadmin(auth.jwt()->>'email') THEN RAISE EXCEPTION 'Superadmin only'; END IF;
  PERFORM _overpayment_resolve(p_request_id, CASE WHEN p_approve THEN 'credit' ELSE 'reject' END, NULL, NULL,
    coalesce(auth.jwt()->>'email', p_reviewer), p_reason);
END $$;
REVOKE ALL ON FUNCTION public.review_overpayment_credit(uuid,boolean,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_overpayment_credit(uuid,boolean,text,text) TO authenticated;