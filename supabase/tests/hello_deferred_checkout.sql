-- All fixtures and payment records roll back inside the sentinel subtransaction.
DO $tests$
DECLARE src students; stu uuid := gen_random_uuid(); sid uuid; r record; inv uuid; n int; before_count int; quote jsonb; branch text; prod uuid; term uuid; base uuid; before_total numeric; due numeric;
BEGIN
 SELECT count(*) INTO before_count FROM invoices;
 BEGIN
  SELECT s.* INTO src FROM students s JOIN branches b ON b.id=s.branch_id WHERE lower(b.country)='singapore' AND NOT _membership_exempt(s.id) ORDER BY s.created_at DESC LIMIT 1;
  IF src.id IS NULL THEN RAISE EXCEPTION 'No eligible fixture'; END IF;
  branch := src.branch_id;
  INSERT INTO students SELECT * FROM jsonb_populate_record(null::students,to_jsonb(src)||jsonb_build_object('id',stu,'student_number','STUDEFERTEST','first_name','ZZDEFERTEST','last_name','ROLLBACK','email','defer-rollback@example.com','phone','+6590000099'));
  INSERT INTO public_chat_sessions(first_name,last_name,date_of_birth,branch_id,matched_student_id) SELECT first_name,last_name,date_of_birth,branch_id,id FROM students WHERE id=stu RETURNING id INTO sid;
  quote := hello_membership_offer(sid,stu);
  IF (quote->>'eligible')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'No membership quote'; END IF;
  IF EXISTS(SELECT 1 FROM invoices WHERE student_id=stu) OR EXISTS(SELECT 1 FROM student_memberships WHERE student_id=stu) THEN RAISE EXCEPTION 'Quote issued an invoice or entitlement'; END IF;
  BEGIN
   PERFORM hello_submit_membership_payment(sid,stu,ARRAY[]::uuid[],'silver',NULL,'paynow',NULL,'defer-no-proof',100);
   RAISE EXCEPTION 'Missing proof accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'Proof of payment is required' THEN RAISE; END IF; END;
  IF EXISTS(SELECT 1 FROM invoices WHERE student_id=stu) THEN RAISE EXCEPTION 'Failed submission left an invoice'; END IF;
  BEGIN
   PERFORM hello_submit_membership_payment(sid,stu,ARRAY[]::uuid[],'silver',NULL,'paynow','rollback-only-proof.png','defer-wrong-amount',99);
   RAISE EXCEPTION 'Wrong amount accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'The amount to pay has changed%' THEN RAISE; END IF; END;
  IF EXISTS(SELECT 1 FROM invoices WHERE student_id=stu) THEN RAISE EXCEPTION 'Mismatch left an invoice'; END IF;
  BEGIN
   PERFORM hello_submit_membership_payment(gen_random_uuid(),stu,ARRAY[]::uuid[],'silver',NULL,'paynow','rollback-only-proof.png','defer-bad-session',100);
   RAISE EXCEPTION 'Invalid session accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'Invalid chat session' THEN RAISE; END IF; END;
  SELECT * INTO r FROM hello_submit_membership_payment(sid,stu,ARRAY[]::uuid[],'silver',NULL,'paynow','rollback-only-proof.png','defer-success-ref',100);
  IF r.total_amount <> 100 OR cardinality(r.invoice_ids) <> 1 OR cardinality(r.invoice_numbers) <> 1 THEN RAISE EXCEPTION 'Incorrect receipt'; END IF;
  inv:=r.invoice_ids[1];
  IF NOT EXISTS(SELECT 1 FROM payments WHERE invoice_id=inv AND amount=100) THEN RAISE EXCEPTION 'Invoice without payment'; END IF;
  PERFORM hello_revert_prepay_discount(sid,stu,ARRAY[inv]);
  IF NOT EXISTS(SELECT 1 FROM invoices WHERE id=inv) THEN RAISE EXCEPTION 'Paid invoice removed on exit'; END IF;
  SELECT * INTO r FROM hello_submit_membership_payment(sid,stu,ARRAY[]::uuid[],'silver',NULL,'paynow','rollback-only-proof.png','defer-success-ref',100);
  IF r.invoice_ids[1]<>inv THEN RAISE EXCEPTION 'Retry returned a different invoice'; END IF;
  SELECT count(*) INTO n FROM invoices WHERE student_id=stu;
  IF n<>1 THEN RAISE EXCEPTION 'Retry duplicated invoice'; END IF;
  SELECT count(*) INTO n FROM payments WHERE invoice_id=inv;
  IF n<>1 THEN RAISE EXCEPTION 'Retry duplicated payment'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Rollback standalone';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 -- Existing unpaid class invoice is preserved on abandonment and failed payment.
 BEGIN
  stu:=gen_random_uuid();
  INSERT INTO students SELECT * FROM jsonb_populate_record(null::students,to_jsonb(src)||jsonb_build_object('id',stu,'student_number','STUDEFERTEST2','first_name','ZZDEFERTEST','last_name','ROLLBACK','email','defer2-rollback@example.com','phone','+6590000098'));
  INSERT INTO public_chat_sessions(first_name,last_name,date_of_birth,branch_id,matched_student_id) SELECT first_name,last_name,date_of_birth,branch_id,id FROM students WHERE id=stu RETURNING id INTO sid;
  SELECT t.id INTO term FROM term_calendars t WHERE t.branch_id=branch AND extract(year FROM t.start_date)=2027 ORDER BY t.start_date LIMIT 1;
  SELECT p.id INTO prod FROM products p JOIN product_categories c ON c.id=p.category_id WHERE c.name='Classes' AND p.is_active ORDER BY p.created_at LIMIT 1;
  IF term IS NULL OR prod IS NULL THEN RAISE EXCEPTION 'No class fixture'; END IF;
  INSERT INTO invoices(invoice_number,student_id,branch_id,status,subtotal,tax_amount,total_amount,amount_paid,balance_due,issue_date,due_date,created_by) VALUES(_next_invoice_number(),stu,branch,'unpaid',100,9,109,0,109,current_date,current_date,'rollback-test') RETURNING id INTO base;
  INSERT INTO invoice_items(invoice_id,product_id,description,quantity,unit_price,tax_rate,tax_amount,total_amount,metadata) VALUES(base,prod,'Rollback class',1,100,9,9,100,jsonb_build_object('term_id',term));
  SELECT total_amount INTO before_total FROM invoices WHERE id=base;
  PERFORM hello_revert_prepay_discount(sid,stu,ARRAY[base]);
  IF NOT EXISTS(SELECT 1 FROM invoices WHERE id=base AND total_amount=before_total) THEN RAISE EXCEPTION 'Existing invoice removed on exit'; END IF;
  BEGIN
   PERFORM hello_submit_membership_payment(sid,stu,ARRAY[base],'basic',base,'paynow',NULL,'defer-combined-fail',before_total+40);
   RAISE EXCEPTION 'Missing combined proof accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'Proof of payment is required' THEN RAISE; END IF; END;
  IF NOT EXISTS(SELECT 1 FROM invoices WHERE id=base AND total_amount=before_total) OR EXISTS(SELECT 1 FROM student_memberships WHERE student_id=stu) THEN RAISE EXCEPTION 'Failure changed existing invoice'; END IF;
  SELECT * INTO r FROM hello_submit_membership_payment(sid,stu,ARRAY[base],'basic',base,'paynow','rollback-only-proof.png','defer-combined-success',before_total+40);
  IF r.total_amount<>before_total+40 THEN RAISE EXCEPTION 'Combined total incorrect'; END IF;
  IF NOT EXISTS(SELECT 1 FROM payments WHERE invoice_id=base) THEN RAISE EXCEPTION 'Combined payment missing'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Rollback combined';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 BEGIN
  stu:=gen_random_uuid();
  INSERT INTO students SELECT * FROM jsonb_populate_record(null::students,to_jsonb(src)||jsonb_build_object('id',stu,'student_number','STUDEFERTEST3','first_name','ZZDEFERTEST','last_name','ROLLBACK','email','defer3-rollback@example.com','phone','+6590000097'));
  INSERT INTO public_chat_sessions(first_name,last_name,date_of_birth,branch_id,matched_student_id) SELECT first_name,last_name,date_of_birth,branch_id,id FROM students WHERE id=stu RETURNING id INTO sid;
  INSERT INTO student_credits(student_id,amount,type,description,created_by) VALUES(stu,100,'manual_adjustment','Rollback-only fixture','rollback-test');
  SELECT * INTO r FROM hello_submit_membership_payment(sid,stu,ARRAY[]::uuid[],'silver',NULL,'paynow',NULL,'defer-credit-only',100);
  IF r.credit_used<>100 OR r.cash_amount<>0 THEN RAISE EXCEPTION 'Credit-only payment incorrect'; END IF;
  inv:=r.invoice_ids[1];
  IF NOT EXISTS(SELECT 1 FROM payments WHERE invoice_id=inv AND payment_method='credit' AND amount=100) THEN RAISE EXCEPTION 'Credit payment missing'; END IF;
  PERFORM hello_revert_prepay_discount(sid,stu,ARRAY[inv]);
  IF NOT EXISTS(SELECT 1 FROM invoices WHERE id=inv) THEN RAISE EXCEPTION 'Credit invoice removed'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Rollback credit';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF (SELECT count(*) FROM invoices) <> before_count OR EXISTS(SELECT 1 FROM students WHERE first_name='ZZDEFERTEST') THEN RAISE EXCEPTION 'Test data persisted'; END IF;
 RAISE NOTICE 'PASS: quotes issue nothing; missing proof, wrong total and invalid session roll back; standalone, combined, credit-only and retry payments preserved; no test data retained';
END $tests$;
