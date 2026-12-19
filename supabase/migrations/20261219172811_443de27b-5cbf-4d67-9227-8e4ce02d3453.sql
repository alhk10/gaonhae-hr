DO $tests$
DECLARE src students; stu uuid; sid uuid; term uuid; prod uuid; base uuid; r record; amount numeric; mode text; original_payment uuid; member_invoice uuid;
BEGIN
 SELECT s.* INTO src FROM students s JOIN branches b ON b.id=s.branch_id WHERE lower(b.country)='singapore' AND NOT _membership_exempt(s.id) ORDER BY s.created_at DESC LIMIT 1;
 SELECT id INTO term FROM term_calendars WHERE branch_id=src.branch_id AND extract(year FROM start_date)=2027 ORDER BY start_date LIMIT 1;
 SELECT p.id INTO prod FROM products p JOIN product_categories c ON c.id=p.category_id WHERE c.name='Classes' AND p.is_active ORDER BY p.created_at LIMIT 1;
 FOREACH mode IN ARRAY ARRAY['full-term','partial','rejected'] LOOP
  BEGIN
   stu:=gen_random_uuid();
   INSERT INTO students SELECT * FROM jsonb_populate_record(null::students,to_jsonb(src)||jsonb_build_object('id',stu,'student_number','STUDEFERMORE','first_name','ZZDEFERMORE','last_name','ROLLBACK','email','defermore-rollback@example.com','phone','+6590000096'));
   INSERT INTO public_chat_sessions(first_name,last_name,date_of_birth,branch_id,matched_student_id) SELECT first_name,last_name,date_of_birth,branch_id,id FROM students WHERE id=stu RETURNING id INTO sid;
   INSERT INTO invoices(invoice_number,student_id,branch_id,status,subtotal,tax_amount,total_amount,amount_paid,balance_due,issue_date,due_date,created_by) VALUES(_next_invoice_number(),stu,src.branch_id,'unpaid',1200,108,1308,0,1308,current_date,current_date,'rollback-test') RETURNING id INTO base;
   INSERT INTO invoice_items(invoice_id,product_id,description,quantity,unit_price,tax_rate,tax_amount,total_amount,metadata) VALUES(base,prod,'Rollback full term',12,100,9,108,1200,jsonb_build_object('term_id',term,'payment_plan','term','weeks',12));
   IF mode IN ('partial','rejected') THEN
    INSERT INTO payments(invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,created_by) VALUES(base,generate_payment_number(),'paynow',10,current_date,false,CASE WHEN mode='rejected' THEN 'rejected' ELSE 'pending_verification' END,'rollback-test') RETURNING id INTO original_payment;
   END IF;
   PERFORM hello_apply_prepay_discount(sid,stu,ARRAY[base]);
   SELECT balance_due INTO amount FROM invoices WHERE id=base;
   SELECT * INTO r FROM hello_submit_membership_payment(sid,stu,ARRAY[base],'basic',base,'paynow','rollback-only-proof.png','defer-more-'||mode,amount+40);
   IF r.total_amount<>amount+40 THEN RAISE EXCEPTION 'Incorrect % total',mode; END IF;
   IF mode='partial' AND cardinality(r.invoice_ids)<>2 THEN RAISE EXCEPTION 'Part-paid membership did not get its own invoice'; END IF;
   IF mode IN ('partial','rejected') AND NOT EXISTS(SELECT 1 FROM payments p WHERE p.id=original_payment AND p.amount=10 AND (mode<>'rejected' OR p.verification_status='rejected')) THEN RAISE EXCEPTION 'Original payment amount or rejected history changed'; END IF;
   PERFORM hello_revert_prepay_discount(sid,stu,r.invoice_ids);
   IF EXISTS(SELECT 1 FROM unnest(r.invoice_ids) x WHERE NOT EXISTS(SELECT 1 FROM invoices WHERE id=x)) THEN RAISE EXCEPTION 'Submitted invoice removed'; END IF;
   RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Rollback additional fixture';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 END LOOP;
 IF EXISTS(SELECT 1 FROM students WHERE first_name='ZZDEFERMORE') THEN RAISE EXCEPTION 'Fixture remained'; END IF;
 RAISE NOTICE 'PASS: full-term discounts, part-paid own membership invoice and rejected payment history preserved; all fixtures rolled back';
END $tests$;