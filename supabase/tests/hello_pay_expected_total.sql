-- Rollback-only regression check, run as the migration owner.
-- /hello refuses a payment when the amount on the pay screen differs from the invoice balance,
-- and records nothing; a matching amount, or a page that sends no amount, goes through.
DO $tests$
DECLARE v_inv record; v_sess uuid; v_hint text; v_ok record;
BEGIN
  SELECT i.id, i.student_id, i.balance_due, s.branch_id, s.first_name, s.last_name, s.date_of_birth INTO v_inv
    FROM invoices i JOIN students s ON s.id = i.student_id
   WHERE i.status = 'unpaid' AND i.balance_due > 0
     AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id) ORDER BY i.created_at DESC LIMIT 1;
  INSERT INTO public_chat_sessions (first_name, last_name, date_of_birth, branch_id, matched_student_id)
  VALUES (v_inv.first_name, v_inv.last_name, v_inv.date_of_birth, v_inv.branch_id, v_inv.student_id) RETURNING id INTO v_sess;
  BEGIN
    PERFORM * FROM pay_public_chat_invoice(v_sess, v_inv.student_id, ARRAY[v_inv.id], 'paynow', 'trial-proof', 'trial-ref-a', v_inv.balance_due + 18.21);
    RAISE EXCEPTION 'A changed amount was accepted';
  EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
    IF v_hint IS DISTINCT FROM 'HELLO_AMOUNT_CHANGED' THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT 1 FROM payments WHERE invoice_id = v_inv.id) THEN RAISE EXCEPTION 'A refused payment was recorded'; END IF;
  SELECT * INTO v_ok FROM pay_public_chat_invoice(v_sess, v_inv.student_id, ARRAY[v_inv.id], 'paynow', 'trial-proof', 'trial-ref-b', v_inv.balance_due);
  IF v_ok.total_amount IS DISTINCT FROM v_inv.balance_due THEN RAISE EXCEPTION 'Matching amount not recorded: %', v_ok.total_amount; END IF;
  RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = 'hello_pay_expected_total passed; rolled back';
END $tests$;
