-- Rollback-only checks for staff-requested refund outcomes and superadmin overrides.
DO $$
DECLARE
  tag text := 'REFUND-CHOICE-' || gen_random_uuid();
  pw text := 'test-' || gen_random_uuid();
  student uuid;
  branch text;
  invoice_ids uuid[] := '{}'::uuid[];
  inv uuid;
  req1 uuid; req2 uuid; req3 uuid; req4 uuid; req5 uuid; req6 uuid;
  r public.invoice_deletion_requests%ROWTYPE;
  n integer;
BEGIN
  BEGIN
    SELECT s.id, s.branch_id::text INTO student, branch FROM students s WHERE s.branch_id IS NOT NULL ORDER BY s.id LIMIT 1;
    IF student IS NULL THEN RAISE EXCEPTION 'A student with a branch is required for the rollback test'; END IF;
    INSERT INTO access_unlock_passwords(password_hash, branch_id, label, view_only)
    VALUES (encode(extensions.digest(pw, 'sha256'), 'hex'), '*', tag, false);

    FOR i IN 1..6 LOOP
      INSERT INTO invoices(invoice_number, student_id, branch_id, subtotal, total_amount, balance_due, status)
      VALUES (tag || '-' || i, student, branch, 100, 100, 100, 'unpaid') RETURNING id INTO inv;
      invoice_ids := array_append(invoice_ids, inv);
      IF i <= 5 THEN
        INSERT INTO payments(invoice_id, payment_number, amount, payment_date, payment_method, is_verified, verification_status)
        VALUES (inv, tag || '-PAY-' || i, 100, current_date, 'cash', true, 'verified');
      END IF;
    END LOOP;

    -- Paid requests must explicitly choose an outcome.
    BEGIN
      PERFORM public.submit_access_invoice_deletion_request(invoice_ids[1], 'Missing choice', 'rollback-test', NULL, pw);
      RAISE EXCEPTION 'Paid request without a choice was accepted';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM <> 'Choose refund as student credits or no refund' THEN RAISE; END IF;
    END;

    -- A valid staff password and branch scope are mandatory.
    BEGIN
      PERFORM public.submit_access_invoice_deletion_request(invoice_ids[1], 'Bad password', 'rollback-test', true, 'wrong-' || tag);
      RAISE EXCEPTION 'Request without a valid staff password was accepted';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM NOT IN ('Not allowed for this branch', 'Staff password required') THEN RAISE; END IF;
    END;

    req1 := public.submit_access_invoice_deletion_request(invoice_ids[1], 'Follow credit', 'rollback-test', true, pw);
    BEGIN
      PERFORM public.submit_access_invoice_deletion_request(invoice_ids[1], 'Duplicate', 'rollback-test', true, pw);
      RAISE EXCEPTION 'Duplicate request was accepted';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM <> 'A delete request is already pending for this invoice' THEN RAISE; END IF;
    END;

    SELECT count(*) INTO n FROM jsonb_array_elements(public.access_pending_approvals(pw)->'deletions') e
      WHERE e->>'id' = req1::text AND e->>'requested_refund_choice' = 'credit' AND (e->>'paid')::numeric = 100;
    IF n <> 1 THEN RAISE EXCEPTION 'Pending approval does not show the staff choice and paid amount'; END IF;

    req2 := public.submit_access_invoice_deletion_request(invoice_ids[2], 'Override credit to none', 'rollback-test', true, pw);
    req3 := public.submit_access_invoice_deletion_request(invoice_ids[3], 'Follow no refund', 'rollback-test', false, pw);
    req4 := public.submit_access_invoice_deletion_request(invoice_ids[4], 'Override none to credit', 'rollback-test', false, pw);
    req5 := public.submit_access_invoice_deletion_request(invoice_ids[5], 'Reject request', 'rollback-test', true, pw);
    req6 := public.submit_access_invoice_deletion_request(invoice_ids[6], 'Unpaid request', 'rollback-test', NULL, pw);

    -- Omitted approver choice follows staff; an explicit choice overrides it.
    PERFORM public.access_invoice_deletion_decide(pw, req1, true, NULL);
    PERFORM public.access_invoice_deletion_decide(pw, req2, true, false);
    PERFORM public.access_invoice_deletion_decide(pw, req3, true, NULL);
    PERFORM public.access_invoice_deletion_decide(pw, req4, true, true);
    PERFORM public.access_invoice_deletion_decide(pw, req5, false, NULL);

    SELECT * INTO r FROM invoice_deletion_requests WHERE id = req1;
    IF r.requested_refund_choice <> 'credit' OR r.refund_choice <> 'credit' OR r.credit_amount <> 100 THEN
      RAISE EXCEPTION 'Credit request/final choice mismatch: %, %, %', r.requested_refund_choice, r.refund_choice, r.credit_amount;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM student_credits WHERE reference_id = 'invoice_deleted:' || invoice_ids[1]::text AND amount = 100) THEN
      RAISE EXCEPTION 'Credit requested but not issued exactly once';
    END IF;

    SELECT * INTO r FROM invoice_deletion_requests WHERE id = req2;
    IF r.requested_refund_choice <> 'credit' OR r.refund_choice <> 'none' OR r.credit_amount <> 0 THEN
      RAISE EXCEPTION 'Credit-to-none override was not preserved';
    END IF;
    IF EXISTS (SELECT 1 FROM student_credits WHERE reference_id = 'invoice_deleted:' || invoice_ids[2]::text) THEN
      RAISE EXCEPTION 'No-refund override issued credit';
    END IF;

    SELECT * INTO r FROM invoice_deletion_requests WHERE id = req3;
    IF r.requested_refund_choice <> 'none' OR r.refund_choice <> 'none' OR r.credit_amount <> 0 THEN
      RAISE EXCEPTION 'No-refund staff choice was not followed';
    END IF;
    IF EXISTS (SELECT 1 FROM student_credits WHERE reference_id = 'invoice_deleted:' || invoice_ids[3]::text) THEN
      RAISE EXCEPTION 'No-refund request issued credit';
    END IF;

    SELECT * INTO r FROM invoice_deletion_requests WHERE id = req4;
    IF r.requested_refund_choice <> 'none' OR r.refund_choice <> 'credit' OR r.credit_amount <> 100 THEN
      RAISE EXCEPTION 'None-to-credit override was not preserved';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM student_credits WHERE reference_id = 'invoice_deleted:' || invoice_ids[4]::text AND amount = 100) THEN
      RAISE EXCEPTION 'Credit override did not issue credit exactly once';
    END IF;

    SELECT * INTO r FROM invoice_deletion_requests WHERE id = req5;
    IF r.status <> 'rejected' OR r.requested_refund_choice <> 'credit' OR r.refund_choice IS NOT NULL THEN
      RAISE EXCEPTION 'Rejected request outcome is incorrect';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM invoices WHERE id = invoice_ids[5]) OR NOT EXISTS (SELECT 1 FROM payments WHERE invoice_id = invoice_ids[5]) THEN
      RAISE EXCEPTION 'Rejection changed the invoice or payments';
    END IF;

    SELECT * INTO r FROM invoice_deletion_requests WHERE id = req6;
    IF r.requested_refund_choice IS NOT NULL THEN RAISE EXCEPTION 'Unpaid request unexpectedly has a refund choice'; END IF;

    RAISE EXCEPTION 'staff_refund_choice_test_rollback';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'staff_refund_choice_test_rollback' THEN RAISE; END IF;
  END;

  IF EXISTS (SELECT 1 FROM invoices WHERE invoice_number LIKE tag || '%')
     OR EXISTS (SELECT 1 FROM access_unlock_passwords WHERE label = tag)
     OR EXISTS (SELECT 1 FROM invoice_deletion_requests WHERE requested_by_email = 'rollback-test' AND reason IN ('Follow credit', 'Override credit to none', 'Follow no refund', 'Override none to credit', 'Reject request', 'Unpaid request'))
     OR EXISTS (SELECT 1 FROM student_credits WHERE description LIKE '%' || tag || '%') THEN
    RAISE EXCEPTION 'Rollback test data survived';
  END IF;
END $$;
