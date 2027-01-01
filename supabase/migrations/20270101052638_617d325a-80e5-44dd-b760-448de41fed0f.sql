-- Run as the migration owner. The nested subtransaction rolls back all test rows.
DO $tests$
DECLARE template invoices%ROWTYPE; stu students%ROWTYPE; inv uuid:=gen_random_uuid(); parent uuid:=gen_random_uuid(); sess uuid;
  row invoice_items%ROWTYPE; before_pay jsonb; before_credits jsonb; result integer; amount numeric; err text; orig_total numeric;
BEGIN
  IF _early_payment_deadline('2027-01-02') <> DATE '2027-01-04'
    OR _early_payment_deadline('2027-01-05') <> DATE '2027-01-05'
    OR _early_payment_deadline('2027-04-03') <> DATE '2027-04-03'
    OR _early_payment_deadline('2026-12-31') <> DATE '2026-12-31' THEN RAISE EXCEPTION 'Deadline scope is wrong'; END IF;
  IF NOT (DATE '2027-01-04' <= _early_payment_deadline('2027-01-02'))
    OR DATE '2027-01-05' <= _early_payment_deadline('2027-01-02')
    OR ('2027-01-04T15:59:59Z'::timestamptz AT TIME ZONE 'Asia/Singapore')::date <> DATE '2027-01-04'
    OR ('2027-01-04T16:00:00Z'::timestamptz AT TIME ZONE 'Asia/Singapore')::date <> DATE '2027-01-05' THEN RAISE EXCEPTION 'Inclusive Singapore cutoff wrong'; END IF;
  SELECT * INTO template FROM invoices WHERE invoice_number='INV-202701-0002';
  IF template.id IS NULL THEN RAISE EXCEPTION 'Test template missing'; END IF;
  SELECT * INTO stu FROM students WHERE id=template.student_id;
  SELECT jsonb_agg(to_jsonb(p) ORDER BY id) INTO before_pay FROM payments p WHERE invoice_id=template.id;
  SELECT jsonb_agg(to_jsonb(c) ORDER BY id) INTO before_credits FROM student_credits c WHERE student_id=stu.id;
  BEGIN
    INSERT INTO invoices SELECT * FROM jsonb_populate_record(NULL::invoices,to_jsonb(template)||jsonb_build_object('id',inv,'invoice_number','INV-EARLY-ROLLBACK-'||inv,'status','unpaid','amount_paid',0,'balance_due',template.total_amount));
    FOR row IN SELECT * FROM invoice_items WHERE invoice_id=template.id LOOP
      row.invoice_id:=inv;
      IF NOT (coalesce(row.metadata,'{}'::jsonb)?'discount_kind') THEN row.id:=parent;
      ELSE row.id:=gen_random_uuid(); row.metadata:=row.metadata||jsonb_build_object('discount_for_item',parent); END IF;
      INSERT INTO invoice_items SELECT row.*;
    END LOOP;
    INSERT INTO public_chat_sessions(first_name,last_name,date_of_birth,branch_id,matched_student_id)
      VALUES(stu.first_name,stu.last_name,stu.date_of_birth,stu.branch_id,stu.id) RETURNING id INTO sess;
    BEGIN
      PERFORM hello_apply_prepay_discount(gen_random_uuid(),stu.id,ARRAY[inv]);
      RAISE EXCEPTION 'Invalid session accepted';
    EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'Invalid chat session' THEN RAISE; END IF; END;
    SELECT total_amount INTO orig_total FROM invoices WHERE id=inv;
    result:=hello_apply_prepay_discount(sess,stu.id,ARRAY[inv]);
    IF result<>1 OR (SELECT count(*) FROM invoice_items WHERE invoice_id=inv AND metadata->>'discount_kind'='early')<>1
      OR (SELECT sum(-total_amount) FROM invoice_items WHERE invoice_id=inv AND metadata->>'discount_kind'='early_2027')<>10
      OR (SELECT total_amount FROM invoices WHERE id=inv)<>orig_total-10 THEN RAISE EXCEPTION 'Missing extra or duplicate base discount'; END IF;
    PERFORM hello_apply_prepay_discount(sess,stu.id,ARRAY[inv]);
    IF (SELECT count(*) FROM invoice_items WHERE invoice_id=inv AND metadata->>'discount_kind'='early_2027')<>1
      OR (SELECT total_amount FROM invoices WHERE id=inv)<>orig_total-10 THEN RAISE EXCEPTION 'Retry duplicated discount'; END IF;
    PERFORM hello_revert_prepay_discount(sess,stu.id,ARRAY[inv]);
    IF (SELECT total_amount FROM invoices WHERE id=inv)<>orig_total
      OR EXISTS(SELECT 1 FROM invoice_items WHERE invoice_id=inv AND metadata->>'discount_kind'='early_2027') THEN RAISE EXCEPTION 'Abandonment did not restore invoice'; END IF;
    INSERT INTO payments(invoice_id,payment_number,payment_method,amount,payment_date,verification_status,created_at)
      VALUES(inv,'PAY-EARLY-ROLLBACK-'||inv,'cash',1,current_date,'pending',now()-interval '1 hour');
    result:=hello_apply_prepay_discount(sess,stu.id,ARRAY[inv]);
    IF result<>1 OR (SELECT amount_paid FROM invoices WHERE id=inv)<>1
      OR (SELECT total_amount FROM invoices WHERE id=inv)<>orig_total-10 THEN RAISE EXCEPTION 'Partial-payment checkout lost discount or payment'; END IF;
    PERFORM hello_revert_prepay_discount(sess,stu.id,ARRAY[inv]);
    IF (SELECT total_amount FROM invoices WHERE id=inv)<>orig_total OR (SELECT amount_paid FROM invoices WHERE id=inv)<>1 THEN RAISE EXCEPTION 'Partial-payment abandonment lost history'; END IF;
    PERFORM _queue_overpayment(inv,10,'early-rollback:'||inv,'early_2027_exception');
    PERFORM _queue_overpayment(inv,10,'early-rollback:'||inv,'early_2027_exception');
    IF (SELECT count(*) FROM invoice_action_requests WHERE invoice_id=inv AND action_type='overpayment_credit')<>1 THEN RAISE EXCEPTION 'Credit request duplicated'; END IF;
    IF (SELECT jsonb_agg(to_jsonb(c) ORDER BY id) FROM student_credits c WHERE student_id=stu.id) IS DISTINCT FROM before_credits THEN RAISE EXCEPTION 'Credit issued without approval'; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback tests passed';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'early_payment_january_exception: date, retry, session, partial payment, abandonment and approval tests passed; all test rows rolled back'; END;
  IF EXISTS(SELECT 1 FROM invoices WHERE id=inv) THEN RAISE EXCEPTION 'Test invoice survived rollback'; END IF;
  IF (SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM payments p WHERE invoice_id=template.id) IS DISTINCT FROM before_pay THEN RAISE EXCEPTION 'Original payments changed'; END IF;
END $tests$;