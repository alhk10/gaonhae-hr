CREATE OR REPLACE FUNCTION public._membership_exempt(p_student uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT coalesce((SELECT coalesce(s.is_employee, false) OR coalesce(b.term_fees_external, false) OR b.id::text = 'headquarters'
    FROM students s LEFT JOIN branches b ON b.id::text = s.branch_id::text WHERE s.id = p_student), false)
$function$;
REVOKE ALL ON FUNCTION public._membership_exempt(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._membership_adj_revert(p_adj uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE a record; v_by text;
BEGIN
  SELECT * INTO a FROM hello_membership_adjustments WHERE id = p_adj FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  -- Early-discount changes were snapshotted after the membership was added, so undo them first.
  PERFORM _prepay_revert(h.id) FROM hello_prepay_adjustments h WHERE h.invoice_id = a.invoice_id
    AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = h.invoice_id AND p.created_at >= h.created_at);
  SELECT created_by INTO v_by FROM invoices WHERE id = a.invoice_id;
  IF v_by = 'public_hello_chat_membership'
     AND NOT EXISTS (SELECT 1 FROM invoice_items WHERE invoice_id = a.invoice_id AND id <> a.item_id)
     AND NOT EXISTS (SELECT 1 FROM payments WHERE invoice_id = a.invoice_id) THEN
    -- Membership-only invoice made for a part-paid invoice: remove it whole.
    DELETE FROM hello_membership_adjustments WHERE id = p_adj;
    PERFORM _delete_invoice_with_refund(a.invoice_id, 'public_hello_chat_membership', NULL, false);
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM invoice_items WHERE id = a.item_id) THEN
    DELETE FROM invoice_items WHERE id = a.item_id;
    UPDATE invoices SET subtotal = round(coalesce(subtotal,0) - (a.amount - a.tax), 2),
      tax_amount = round(coalesce(tax_amount,0) - a.tax, 2),
      total_amount = round(coalesce(total_amount,0) - a.amount, 2), updated_at = now()
    WHERE id = a.invoice_id;
    PERFORM recalc_invoice_from_payments(a.invoice_id);
  END IF;
  DELETE FROM hello_membership_adjustments WHERE id = p_adj;
END $function$;

CREATE OR REPLACE FUNCTION public._membership_adj_release(p_student uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r record;
BEGIN
  FOR r IN SELECT h.id FROM hello_membership_adjustments h JOIN invoices i ON i.id = h.invoice_id
            WHERE i.student_id = p_student
              AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = h.invoice_id AND p.created_at >= h.created_at) LOOP
    PERFORM _membership_adj_revert(r.id);
  END LOOP;
END $function$;
REVOKE ALL ON FUNCTION public._membership_adj_release(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.hello_add_membership_to_invoice(p_session_id uuid, p_student_id uuid, p_invoice_id uuid, p_tier text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_branch text; v_country text; v_inv record; v_prod record; v_price numeric; v_tax numeric; v_id uuid; v_new uuid;
BEGIN
  IF NOT _validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
  SELECT s.branch_id, b.country INTO v_branch, v_country FROM students s LEFT JOIN branches b ON b.id = s.branch_id WHERE s.id = p_student_id;
  IF lower(coalesce(v_country,'')) <> 'singapore' THEN RAISE EXCEPTION 'Membership is for Singapore branches'; END IF;
  IF _membership_exempt(p_student_id) THEN RAISE EXCEPTION 'Membership is not required for this student'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('membership:' || p_student_id::text, 0));
  PERFORM _prepay_cleanup(ARRAY[p_invoice_id]);
  PERFORM _membership_adj_release(p_student_id);
  IF EXISTS (SELECT 1 FROM student_memberships WHERE student_id = p_student_id AND membership_year = 2027) THEN RAISE EXCEPTION 'A 2027 membership is already on record'; END IF;
  SELECT * INTO v_inv FROM invoices WHERE id = p_invoice_id AND student_id = p_student_id FOR UPDATE;
  IF v_inv.id IS NULL OR lower(coalesce(v_inv.status,'')) IN ('paid','verified','cancelled','refunded','void') THEN RAISE EXCEPTION 'Invoice is not open for changes'; END IF;
  IF EXISTS (SELECT 1 FROM invoice_items ii LEFT JOIN products pr ON pr.id = ii.product_id
     WHERE ii.invoice_id = v_inv.id AND (pr.metadata ? 'membership_tier' OR ii.metadata ? 'membership_tier' OR ii.description ILIKE '%membership%')) THEN
    RAISE EXCEPTION 'This invoice already includes a membership';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM invoice_items ii JOIN term_calendars t ON t.id::text = ii.metadata->>'term_id'
     JOIN products pr ON pr.id = ii.product_id JOIN product_categories pc ON pc.id = pr.category_id
     WHERE ii.invoice_id = v_inv.id AND pc.name = 'Classes' AND extract(year FROM t.start_date) = 2027) THEN RAISE EXCEPTION 'Not a 2027 class invoice'; END IF;

  IF EXISTS (SELECT 1 FROM payments WHERE invoice_id = v_inv.id AND coalesce(verification_status,'pending') <> 'rejected') THEN
    -- Part-paid invoice: its lines stay as they are; the membership gets its own invoice.
    v_new := _membership_own_invoice(p_student_id, p_tier, NULL);
    SELECT id, total_amount, coalesce(tax_amount,0) INTO v_id, v_price, v_tax FROM invoice_items WHERE invoice_id = v_new LIMIT 1;
    INSERT INTO hello_membership_adjustments (session_id, invoice_id, item_id, amount, tax) VALUES (p_session_id, v_new, v_id, v_price, v_tax);
    RETURN (SELECT jsonb_build_object('invoice_id', id, 'invoice_number', invoice_number, 'balance_due', balance_due, 'own_invoice', true) FROM invoices WHERE id = v_new);
  END IF;

  PERFORM _prepay_revert(h.id) FROM hello_prepay_adjustments h WHERE h.invoice_id = v_inv.id;
  SELECT id, name INTO v_prod FROM products WHERE metadata->>'membership_tier' = p_tier AND (metadata->>'membership_year')::int = 2027 LIMIT 1;
  IF v_prod.id IS NULL THEN RAISE EXCEPTION 'Unknown membership'; END IF;
  v_price := _membership_price(v_branch, p_tier);
  v_tax := round(v_price - v_price / 1.09, 2);
  INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
  VALUES (v_inv.id, v_prod.id, v_prod.name, 1, v_price, 9, v_tax, v_price,
    jsonb_build_object('membership_tier', p_tier, 'membership_year', 2027, 'gst_included', true, 'source', 'hello_pay'), 'public_hello_chat_membership', 'public_hello_chat_membership')
  RETURNING id INTO v_id;
  UPDATE invoices SET subtotal = round(coalesce(subtotal,0) + v_price - v_tax, 2), tax_amount = round(coalesce(tax_amount,0) + v_tax, 2),
    total_amount = round(coalesce(total_amount,0) + v_price, 2), updated_at = now() WHERE id = v_inv.id;
  INSERT INTO hello_membership_adjustments (session_id, invoice_id, item_id, amount, tax) VALUES (p_session_id, v_inv.id, v_id, v_price, v_tax);
  PERFORM recalc_invoice_from_payments(v_inv.id);
  RETURN (SELECT jsonb_build_object('invoice_id', id, 'invoice_number', invoice_number, 'balance_due', balance_due, 'own_invoice', false) FROM invoices WHERE id = v_inv.id);
END $function$;

DO $mig$
DECLARE d text; n text;
  PROCEDURE_DUMMY int;
BEGIN
  -- hello_membership_offer
  d := pg_get_functiondef('public.hello_membership_offer(uuid,uuid)'::regprocedure);
  n := replace(d, 'PERFORM _membership_adj_cleanup(NULL);', 'PERFORM _prepay_cleanup(NULL);');
  IF n = d THEN RAISE EXCEPTION 'offer patch 1 failed'; END IF; d := n;
  n := replace(d, $a$THEN RETURN jsonb_build_object('eligible', false); END IF;
  IF EXISTS$a$, $b$THEN RETURN jsonb_build_object('eligible', false); END IF;
  IF _membership_exempt(p_student_id) THEN RETURN jsonb_build_object('eligible', false, 'exempt', true); END IF;
  IF EXISTS$b$);
  IF n = d THEN RAISE EXCEPTION 'offer patch 2 failed'; END IF;
  EXECUTE n;

  -- hello_membership_status
  d := pg_get_functiondef('public.hello_membership_status(uuid,uuid)'::regprocedure);
  n := replace(d, $a$<> 'singapore' THEN RETURN jsonb_build_object('eligible', false); END IF;$a$,
    $b$<> 'singapore' THEN RETURN jsonb_build_object('eligible', false); END IF;
  IF public._membership_exempt(p_student_id) THEN RETURN jsonb_build_object('eligible', false, 'exempt', true); END IF;$b$);
  IF n = d THEN RAISE EXCEPTION 'status patch failed'; END IF;
  EXECUTE n;

  -- hello_add_membership
  d := pg_get_functiondef('public.hello_add_membership(uuid,uuid,text)'::regprocedure);
  n := replace(d, $a$RAISE EXCEPTION 'Membership is for Singapore branches'; END IF;$a$,
    $b$RAISE EXCEPTION 'Membership is for Singapore branches'; END IF;
  IF public._membership_exempt(p_student_id) THEN RAISE EXCEPTION 'Membership is not required for this student'; END IF;$b$);
  IF n = d THEN RAISE EXCEPTION 'add patch failed'; END IF;
  EXECUTE n;

  -- submit_public_chat_invoice
  d := pg_get_functiondef('public.submit_public_chat_invoice(uuid,uuid,text,text,jsonb,numeric,text,text,text)'::regprocedure);
  IF (length(d) - length(replace(d, 'v_qty := 1;', ''))) / length('v_qty := 1;') <> 1 THEN RAISE EXCEPTION 'submit anchor not unique'; END IF;
  n := replace(d, 'v_qty := 1;', $b$PERFORM pg_advisory_xact_lock(hashtextextended('membership:' || p_student_id::text, 0));
      IF public._membership_exempt(p_student_id) THEN RAISE EXCEPTION 'Membership is not required for this student. Please remove it from this payment.'; END IF;
      PERFORM public._membership_adj_release(p_student_id);
      IF EXISTS (SELECT 1 FROM public.student_memberships sm WHERE sm.student_id = p_student_id
                  AND sm.membership_year = (v_product.metadata->>'membership_year')::int) THEN
        RAISE EXCEPTION 'A % membership is already on record for this student. Please remove it from this payment.', v_product.metadata->>'membership_year';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_items) e JOIN public.term_calendars tc ON tc.id::text = NULLIF(e->>'term_id','')
                      WHERE extract(year FROM tc.start_date)::int = (v_product.metadata->>'membership_year')::int) THEN
        RAISE EXCEPTION 'The % membership can only be added when paying a % term.', v_product.metadata->>'membership_year', v_product.metadata->>'membership_year';
      END IF;
      v_qty := 1;$b$);
  EXECUTE n;

  -- hello_apply_prepay_discount: keep GST-included lines (membership) out of the back-derived base
  d := pg_get_functiondef('public.hello_apply_prepay_discount(uuid,uuid,uuid[])'::regprocedure);
  n := replace(d, 'THEN _tax_floor(greatest(round(inv.tax_amount * 100 / v_rate, 2) - v_delta, 0) * v_rate / 100)',
    $b$THEN _tax_floor(greatest(round((inv.tax_amount - (SELECT coalesce(sum(x.tax_amount),0) FROM invoice_items x WHERE x.invoice_id = inv.id AND coalesce(x.metadata->>'gst_included', x.metadata->>'tax_inclusive', '') = 'true' AND NOT (coalesce(x.metadata,'{}'::jsonb) ? 'discount_kind') AND nullif(x.metadata->>'term_id','') IS NULL)) * 100 / v_rate, 2) - v_delta, 0) * v_rate / 100)
                         + (SELECT coalesce(sum(x.tax_amount),0) FROM invoice_items x WHERE x.invoice_id = inv.id AND coalesce(x.metadata->>'gst_included', x.metadata->>'tax_inclusive', '') = 'true' AND NOT (coalesce(x.metadata,'{}'::jsonb) ? 'discount_kind') AND nullif(x.metadata->>'term_id','') IS NULL)$b$);
  IF n = d THEN RAISE EXCEPTION 'prepay patch failed'; END IF;
  EXECUTE n;

  -- pay_public_chat_invoice: a payment makes the temporary changes permanent
  d := pg_get_functiondef('public.pay_public_chat_invoice(uuid,uuid,uuid[],text,text,text)'::regprocedure);
  n := replace(d, '-- Invoice totals/status are recalculated by the payments sync trigger.',
    $b$DELETE FROM public.hello_prepay_adjustments WHERE invoice_id = ANY (p_invoice_ids);
  DELETE FROM public.hello_membership_adjustments WHERE invoice_id = ANY (p_invoice_ids);
  -- Invoice totals/status are recalculated by the payments sync trigger.$b$);
  IF n = d THEN RAISE EXCEPTION 'pay patch failed'; END IF;
  EXECUTE n;

  -- access_membership_payments: exempt students
  d := pg_get_functiondef('public.access_membership_payments(text,integer)'::regprocedure);
  IF (length(d) - length(replace(d, $a$'none'::text,$a$, ''))) / length($a$'none'::text,$a$) <> 1 THEN RAISE EXCEPTION 'tab anchor not unique'; END IF;
  n := replace(d, $a$'none'::text,$a$, $b$(CASE WHEN public._membership_exempt(s.id) THEN 'exempt' ELSE 'none' END)::text,$b$);
  d := n;
  n := replace(d, 'public._membership_t1_invoice(s.id) IS NOT NULL)', 'public._membership_t1_invoice(s.id) IS NOT NULL AND NOT public._membership_exempt(s.id))');
  IF n = d THEN RAISE EXCEPTION 'tab patch 2 failed'; END IF;
  EXECUTE n;
END $mig$;