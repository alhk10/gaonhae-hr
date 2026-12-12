CREATE OR REPLACE FUNCTION public._membership_own_invoice(p_student uuid, p_tier text, p_item uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_branch text; v_prod record; v_price numeric; v_tax numeric; v_inv uuid; v_no text; v_old uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Singapore')::date;
BEGIN
  SELECT branch_id::text INTO v_branch FROM students WHERE id = p_student;
  IF p_item IS NOT NULL THEN
    SELECT invoice_id, total_amount, coalesce(tax_amount,0) INTO v_old, v_price, v_tax FROM invoice_items WHERE id = p_item;
    IF v_old IS NULL THEN RAISE EXCEPTION 'Membership line not found'; END IF;
  ELSE
    SELECT id, name INTO v_prod FROM products WHERE metadata->>'membership_tier' = p_tier AND (metadata->>'membership_year')::int = 2027 LIMIT 1;
    IF v_prod.id IS NULL THEN RAISE EXCEPTION 'Unknown membership'; END IF;
    v_price := public._membership_price(v_branch, p_tier);
    v_tax := round(v_price - v_price / 1.09, 2);
  END IF;
  v_no := public._next_invoice_number();
  INSERT INTO invoices (invoice_number, student_id, branch_id, status, subtotal, tax_amount, discount_amount, total_amount, amount_paid, balance_due,
    issue_date, due_date, notes, internal_notes, created_by, updated_by)
  VALUES (v_no, p_student, v_branch, 'unpaid', round(v_price - v_tax, 2), v_tax, 0, v_price, 0, v_price,
    v_today, v_today + 30, '2027 Annual Membership', 'source=public_hello_chat_membership;', 'public_hello_chat_membership', 'public_hello_chat_membership')
  RETURNING id INTO v_inv;
  IF p_item IS NOT NULL THEN
    UPDATE invoice_items SET invoice_id = v_inv, updated_at = now() WHERE id = p_item;
    UPDATE student_memberships SET invoice_id = v_inv WHERE invoice_item_id = p_item;
    UPDATE invoices SET subtotal = round(coalesce(subtotal,0) - (v_price - v_tax), 2), tax_amount = round(coalesce(tax_amount,0) - v_tax, 2),
      total_amount = round(coalesce(total_amount,0) - v_price, 2), updated_at = now() WHERE id = v_old;
    PERFORM public.recalc_invoice_from_payments(v_old);
    INSERT INTO invoice_change_logs (invoice_id, action, changed_by, changes)
    SELECT v_old, 'membership_moved', 'system', jsonb_build_object('to_invoice', v_no, 'amount', v_price, 'reason', 'Membership added after Term 1 was paid goes on its own invoice')
    WHERE EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'invoice_change_logs' AND column_name = 'changes')
      AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'invoice_change_logs' AND column_name = 'changed_by');
  ELSE
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (v_inv, v_prod.id, v_prod.name, 1, v_price, 9, v_tax, v_price,
      jsonb_build_object('membership_tier', p_tier, 'membership_year', 2027, 'gst_included', true, 'source', 'hello'), 'public_hello_chat_membership', 'public_hello_chat_membership');
  END IF;
  UPDATE invoices SET subtotal = round(v_price - v_tax, 2), tax_amount = v_tax, total_amount = v_price WHERE id = v_inv;
  PERFORM public.recalc_invoice_from_payments(v_inv);
  RETURN v_inv;
END $fn$;
REVOKE ALL ON FUNCTION public._membership_own_invoice(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._membership_own_invoice(uuid, text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.hello_add_membership(p_session_id uuid, p_student_id uuid, p_tier text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_country text; v_id uuid;
BEGIN
  IF NOT public._validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
  SELECT b.country INTO v_country FROM students s LEFT JOIN branches b ON b.id = s.branch_id WHERE s.id = p_student_id;
  IF lower(coalesce(v_country,'')) <> 'singapore' THEN RAISE EXCEPTION 'Membership is for Singapore branches'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('membership:' || p_student_id::text, 0));
  IF EXISTS (SELECT 1 FROM student_memberships WHERE student_id = p_student_id AND membership_year = 2027) THEN RAISE EXCEPTION 'A 2027 membership is already on record'; END IF;
  IF public._membership_t1_invoice(p_student_id) IS NULL THEN RAISE EXCEPTION 'Please pay 2027 Term 1 fees first'; END IF;
  -- Its own invoice, so the paid Term 1 invoice is never turned part-paid.
  v_id := public._membership_own_invoice(p_student_id, p_tier, NULL);
  RETURN (SELECT jsonb_build_object('invoice_id', id, 'invoice_number', invoice_number, 'balance_due', balance_due) FROM invoices WHERE id = v_id);
END $fn$;

DO $do$
DECLARE r record;
BEGIN
  FOR r IN SELECT ii.id, i.student_id FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
           WHERE i.invoice_number IN ('INV-202612-0078','INV-202612-0108') AND ii.metadata->>'membership_tier' = 'basic'
             AND ii.metadata->>'source' = 'hello' AND i.status::text = 'partially_paid' LOOP
    PERFORM public._membership_own_invoice(r.student_id, 'basic', r.id);
  END LOOP;
END $do$;