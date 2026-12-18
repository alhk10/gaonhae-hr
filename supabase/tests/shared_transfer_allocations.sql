-- Rollback-only shared-transfer regression checks, run as the migration owner.
DO $tests$
DECLARE
  v_source uuid;
  v_student uuid := gen_random_uuid();
  v_branch text;
  v_session uuid;
  v_invoices uuid[] := ARRAY[gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  v_numbers text[] := ARRAY['SHARED-TEST-' || gen_random_uuid() || '-1', 'SHARED-TEST-' || gen_random_uuid() || '-2', 'SHARED-TEST-' || gen_random_uuid() || '-3'];
  v_single uuid := gen_random_uuid();
  v_single_number text := 'SHARED-TEST-' || gen_random_uuid() || '-SINGLE';
  v_proof text := 'rollback/shared-' || gen_random_uuid() || '.png';
  v_ref text := 'shared-rollback-' || gen_random_uuid();
  v_password text := gen_random_uuid()::text;
  v_payment uuid;
  v_single_payment uuid;
  v_request uuid;
  v_note text;
  v_result text;
  v_superadmin text := 'shared-transfer-rollback@invalid.example';
  v_count integer;
  v_payments jsonb;
BEGIN
  BEGIN
    SELECT s.id, s.branch_id INTO v_source, v_branch
    FROM students s JOIN branches b ON b.id = s.branch_id
    WHERE upper(COALESCE(b.currency, 'SGD')) = 'SGD'
    ORDER BY s.created_at DESC LIMIT 1;
    IF v_source IS NULL THEN RAISE EXCEPTION 'No source student for rollback fixture'; END IF;

    INSERT INTO students
    SELECT * FROM jsonb_populate_record(
      null::students,
      (SELECT to_jsonb(s) FROM students s WHERE s.id = v_source)
      || jsonb_build_object(
        'id', v_student, 'student_number', 'STUTESTSHARED',
        'first_name', 'ZZTESTSHARED', 'last_name', 'ROLLBACK',
        'email', 'zztestshared-rollback@example.com', 'phone', '+6590000098'
      )
    );

    INSERT INTO superadmin_users(employee_email, employee_name, created_by)
    VALUES (v_superadmin, 'SHARED TRANSFER ROLLBACK', 'rollback');
    PERFORM set_config('request.jwt.claims', json_build_object('email', v_superadmin)::text, true);
    INSERT INTO access_unlock_passwords(password_hash, branch_id, label)
    VALUES (encode(extensions.digest(v_password, 'sha256'), 'hex'), NULL, 'SHARED-ROLLBACK-' || v_student);

    INSERT INTO invoices(id, invoice_number, branch_id, student_id, customer_type, customer_name, issue_date, subtotal, total_amount, balance_due, status)
    VALUES
      (v_invoices[1], v_numbers[1], v_branch, v_student, 'student', 'ZZTESTSHARED ROLLBACK', current_date, 10, 10, 10, 'unpaid'),
      (v_invoices[2], v_numbers[2], v_branch, v_student, 'student', 'ZZTESTSHARED ROLLBACK', current_date, 20, 20, 20, 'unpaid'),
      (v_invoices[3], v_numbers[3], v_branch, v_student, 'student', 'ZZTESTSHARED ROLLBACK', current_date, 30, 30, 30, 'unpaid');

    INSERT INTO public_chat_sessions(first_name, last_name, date_of_birth, branch_id, matched_student_id)
    SELECT first_name, last_name, date_of_birth, branch_id, id FROM students WHERE id = v_student
    RETURNING id INTO v_session;

    PERFORM * FROM pay_public_chat_invoice(v_session, v_student, v_invoices, 'bank_transfer', v_proof, v_ref, 60);

    SELECT id INTO v_payment FROM payments WHERE invoice_id = v_invoices[1] AND payment_method = 'bank_transfer';
    SELECT notes INTO v_note FROM payments WHERE id = v_payment;
    IF v_note NOT ILIKE '%Shared bank transfer S$60.00: S$10.00 applied to this invoice;%'
       OR v_note NOT ILIKE '%S$20.00 also applied to ' || v_numbers[2] || '%'
       OR v_note NOT ILIKE '%S$30.00 also applied to ' || v_numbers[3] || '%' THEN
      RAISE EXCEPTION 'First shared note is wrong: %', v_note;
    END IF;
    SELECT notes INTO v_note FROM payments WHERE invoice_id = v_invoices[2] AND payment_method = 'bank_transfer';
    IF v_note NOT ILIKE '%Shared bank transfer S$60.00: S$20.00 applied to this invoice;%'
       OR v_note NOT ILIKE '%S$10.00 also applied to ' || v_numbers[1] || '%'
       OR v_note NOT ILIKE '%S$30.00 also applied to ' || v_numbers[3] || '%' THEN
      RAISE EXCEPTION 'Second shared note is wrong: %', v_note;
    END IF;
    SELECT notes INTO v_note FROM payments WHERE invoice_id = v_invoices[3] AND payment_method = 'bank_transfer';
    IF v_note NOT ILIKE '%Shared bank transfer S$60.00: S$30.00 applied to this invoice;%'
       OR v_note NOT ILIKE '%S$10.00 also applied to ' || v_numbers[1] || '%'
       OR v_note NOT ILIKE '%S$20.00 also applied to ' || v_numbers[2] || '%' THEN
      RAISE EXCEPTION 'Third shared note is wrong: %', v_note;
    END IF;

    v_payments := access_invoice_payments(v_password, v_invoices[1]);
    IF v_payments->0->>'invoice_id' IS DISTINCT FROM v_invoices[1]::text
       OR v_payments->0->>'notes' NOT ILIKE '%Shared bank transfer%' THEN
      RAISE EXCEPTION 'Password invoice reader omitted shared note fields: %', v_payments;
    END IF;

    UPDATE payments SET proof_scan_amount = 60, proof_scan_status = 'match'
    WHERE invoice_id = ANY(v_invoices) AND payment_method = 'bank_transfer';
    BEGIN
      PERFORM apply_scanned_payment_amount(v_password, v_payment);
      RAISE EXCEPTION 'Shared direct correction was accepted';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM = 'Shared direct correction was accepted' OR SQLERRM NOT ILIKE '%shared across invoices%' THEN RAISE; END IF;
    END;
    IF (SELECT amount FROM payments WHERE id = v_payment) <> 10 THEN RAISE EXCEPTION 'Shared direct guard changed the allocation'; END IF;

    INSERT INTO invoice_action_requests(invoice_id, action_type, request_data, invoice_number, student_name, status)
    VALUES (v_invoices[1], 'payment_amount', jsonb_build_object('payment_id', v_payment, 'new_amount', 60), v_numbers[1], 'ZZTESTSHARED ROLLBACK', 'pending')
    RETURNING id INTO v_request;
    BEGIN
      PERFORM approve_scanned_payment_amount(v_request);
      RAISE EXCEPTION 'Shared approval was accepted';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM = 'Shared approval was accepted' OR SQLERRM NOT ILIKE '%shared across invoices%' THEN RAISE; END IF;
    END;
    IF (SELECT status FROM invoice_action_requests WHERE id = v_request) <> 'pending'
       OR (SELECT amount FROM payments WHERE id = v_payment) <> 10 THEN
      RAISE EXCEPTION 'Shared approval guard changed saved data';
    END IF;

    SELECT COUNT(*) INTO v_count FROM invoice_action_requests
    WHERE invoice_id = ANY(v_invoices) AND action_type = 'overpayment_credit';
    IF v_count <> 0 THEN RAISE EXCEPTION 'Exact shared allocations raised overpayments'; END IF;

    INSERT INTO invoices(id, invoice_number, branch_id, student_id, customer_type, customer_name, issue_date, subtotal, total_amount, balance_due, status)
    VALUES (v_single, v_single_number, v_branch, v_student, 'student', 'ZZTESTSHARED ROLLBACK', current_date, 25, 25, 25, 'unpaid');
    INSERT INTO payments(invoice_id, payment_number, payment_method, amount, payment_date, proof_of_payment_url, proof_scan_amount, proof_scan_status, verification_status)
    VALUES (v_single, 'SHARED-ROLLBACK-SINGLE', 'paynow', 20, current_date, 'rollback/single-' || gen_random_uuid() || '.png', 25, 'mismatch', 'pending')
    RETURNING id INTO v_single_payment;
    v_result := apply_scanned_payment_amount(v_password, v_single_payment);
    IF v_result <> 'applied' OR (SELECT amount FROM payments WHERE id = v_single_payment) <> 25 THEN
      RAISE EXCEPTION 'Single-invoice correction no longer works: %', v_result;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM payment_amount_corrections WHERE submission_id = v_single_payment AND old_total = 20 AND new_total = 25) THEN
      RAISE EXCEPTION 'Single-invoice correction was not audited';
    END IF;

    PERFORM _queue_overpayment(v_single, 5, 'shared-rollback-over-' || v_single, 'rollback');
    IF NOT EXISTS (SELECT 1 FROM invoice_action_requests WHERE invoice_id = v_single AND action_type = 'overpayment_credit' AND status = 'pending') THEN
      RAISE EXCEPTION 'A genuine overpayment was not queued';
    END IF;

    RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = 'shared_transfer_allocations passed; rolled back';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN
    RAISE NOTICE 'PASS checkout notes, three-way split, direct and approval guards, single correction and genuine overpayment (rolled back)';
  END;

  IF EXISTS (SELECT 1 FROM students WHERE id = v_student)
     OR EXISTS (SELECT 1 FROM invoices WHERE id = ANY(v_invoices) OR id = v_single)
     OR EXISTS (SELECT 1 FROM access_unlock_passwords WHERE label = 'SHARED-ROLLBACK-' || v_student)
     OR EXISTS (SELECT 1 FROM superadmin_users WHERE employee_email = v_superadmin) THEN
    RAISE EXCEPTION 'Shared-transfer test data survived rollback';
  END IF;
END;
$tests$;
