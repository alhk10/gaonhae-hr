-- Subtransaction tests: all students, invoices, passwords, payments, requests and credits roll back.
DO $tests$
DECLARE src students%ROWTYPE; template invoices%ROWTYPE; sid uuid:=gen_random_uuid(); inv uuid:=gen_random_uuid(); inv2 uuid:=gen_random_uuid(); pid uuid:=gen_random_uuid(); pid2 uuid:=gen_random_uuid(); req uuid; n int; pass text:=gen_random_uuid()::text; wrong text:=gen_random_uuid()::text; other_branch text; j jsonb;
BEGIN
 BEGIN
  SELECT * INTO template FROM invoices WHERE invoice_number='INV-202612-0144';
  SELECT * INTO src FROM students WHERE id=template.student_id;
  SELECT id INTO other_branch FROM branches WHERE id<>template.branch_id LIMIT 1;
  INSERT INTO students SELECT * FROM jsonb_populate_record(NULL::students,to_jsonb(src)||jsonb_build_object('id',sid,'student_number','STUSCANROLLBACK','first_name','ZZSCANROLLBACK','last_name','TEST','email','scan-rollback@example.com','phone','+6590000011'));
  INSERT INTO invoices SELECT * FROM jsonb_populate_record(NULL::invoices,to_jsonb(template)||jsonb_build_object('id',inv,'invoice_number','INV-SCAN-ROLLBACK-A','student_id',sid,'status','unpaid','amount_paid',0,'balance_due',583.15,'created_by','rollback-test'));
  INSERT INTO student_credits(student_id,amount,type,description,created_by) VALUES(sid,10.9,'manual_adjustment','Rollback-only credit','rollback-test'),(sid,-10.9,'credit_applied','Rollback-only used credit','rollback-test');
  INSERT INTO payments(invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,verified_by,client_ref) VALUES(inv,'PAY-SCAN-ROLLBACK-C','credit',10.9,current_date,true,'verified','rollback-test','scan-rollback:cr');
  INSERT INTO payments(id,invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,verified_by,proof_of_payment_url,proof_scan_amount,proof_scan_status,proof_scan_details,client_ref) VALUES(pid,inv,'PAY-SCAN-ROLLBACK-A','paynow',572.25,current_date,true,'verified','rollback-test','rollback-only-proof-a.png',583.15,'mismatch',jsonb_build_object('reference','scan-rollback-a','paid_at','2026-12-20T13:28:00'),'scan-rollback:cash');
  SELECT id INTO req FROM invoice_action_requests WHERE invoice_id=inv AND action_type='overpayment_credit' AND status='pending';
  IF req IS NULL OR (SELECT (request_data->>'amount')::numeric FROM invoice_action_requests WHERE id=req)<>10.9 THEN RAISE EXCEPTION 'Credit-first excess not queued'; END IF;
  IF (SELECT sum(amount) FROM student_credits WHERE student_id=sid)<>0 OR (SELECT amount FROM payments WHERE id=pid)<>572.25 THEN RAISE EXCEPTION 'Credit or cash allocation changed'; END IF;
  PERFORM public._scan_overpayment_refresh(pid); PERFORM public._scan_overpayment_refresh(pid);
  IF (SELECT count(*) FROM invoice_action_requests WHERE invoice_id=inv AND action_type='overpayment_credit')<>1 THEN RAISE EXCEPTION 'Retry duplicated excess'; END IF;
  IF public._auto_payment_tallies((SELECT p FROM payments p WHERE id=pid)) THEN RAISE EXCEPTION 'Overpayment was hidden'; END IF;
  INSERT INTO access_unlock_passwords(password_hash,branch_id,label,view_only) VALUES(encode(extensions.digest(pass,'sha256'),'hex'),template.branch_id,'Rollback only',false),(encode(extensions.digest(wrong,'sha256'),'hex'),other_branch,'Rollback only',false);
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.access_overpayment_requests(pass)) x WHERE x->>'id'=req::text) THEN RAISE EXCEPTION 'Own branch cannot see request'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(public.access_overpayment_requests(wrong)) x WHERE x->>'id'=req::text) THEN RAISE EXCEPTION 'Other branch saw request'; END IF;
  BEGIN
   PERFORM public.access_overpayment_decide(wrong,req,'credit',sid);
   RAISE EXCEPTION 'Other branch resolved request';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'Not allowed for this branch' THEN RAISE; END IF; END;
  j:=public.access_overpayment_decide(pass,req,'credit',sid);
  IF (SELECT sum(amount) FROM student_credits WHERE student_id=sid)<>10.9 THEN RAISE EXCEPTION 'Own branch did not credit excess'; END IF;
  IF (SELECT proof_scan_details->>'overpayment_status' FROM payments WHERE id=pid)<>'approved' THEN RAISE EXCEPTION 'Review status not refreshed'; END IF;
  BEGIN
   PERFORM public.access_overpayment_decide(pass,req,'credit',sid);
   RAISE EXCEPTION 'Reviewed request credited twice';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'Request already reviewed' THEN RAISE; END IF; END;
  -- No-reference sibling/family transfer, two upload URLs, same full time and scanned amount.
  INSERT INTO invoices SELECT * FROM jsonb_populate_record(NULL::invoices,to_jsonb(template)||jsonb_build_object('id',inv2,'invoice_number','INV-SCAN-ROLLBACK-B','student_id',sid,'total_amount',621.3,'subtotal',570,'tax_amount',51.3,'status','unpaid','amount_paid',0,'balance_due',621.3,'created_by','rollback-test'));
  INSERT INTO payments(id,invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,verified_by,proof_of_payment_url,proof_scan_amount,proof_scan_status,proof_scan_details) VALUES(pid2,inv2,'PAY-SCAN-ROLLBACK-B','paynow',621.3,current_date,true,'verified','rollback-test','rollback-only-family-b.png',1242.6,'mismatch',jsonb_build_object('paid_at','2026-12-20T12:00:00','recipient','Rollback recipient','currency','SGD'));
  INSERT INTO payments(invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,verified_by,proof_of_payment_url,proof_scan_amount,proof_scan_status,proof_scan_details) VALUES(inv2,'PAY-SCAN-ROLLBACK-B2','paynow',621.3,current_date,true,'verified','rollback-test','rollback-only-family-b2.png',1242.6,'mismatch',jsonb_build_object('paid_at','2026-12-20T12:00:00','recipient','Rollback recipient','currency','SGD'));
  IF (SELECT proof_scan_details->>'shared_total' FROM payments WHERE id=pid2)<>'1242.60' OR (SELECT (proof_scan_details->>'overpayment_amount')::numeric FROM payments WHERE id=pid2)<>0 THEN RAISE EXCEPTION 'Family transfer falsely overpaid'; END IF;
  IF EXISTS(SELECT 1 FROM invoice_action_requests WHERE invoice_id=inv2 AND action_type='overpayment_credit' AND status='pending') THEN RAISE EXCEPTION 'Fully allocated transfer request still pending'; END IF;
  -- Exact transfer and shortage stay unchanged.
  UPDATE payments SET proof_scan_amount=572.25 WHERE id=pid;
  IF (SELECT (proof_scan_details->>'overpayment_amount')::numeric FROM payments WHERE id=pid)<>0 THEN RAISE EXCEPTION 'Exact transfer falsely overpaid'; END IF;
  UPDATE payments SET proof_scan_amount=550,proof_scan_status='mismatch',verification_status='pending',is_verified=false WHERE id=pid;
  IF public._payment_counted_amount((SELECT p FROM payments p WHERE id=pid))<>550 THEN RAISE EXCEPTION 'Shortage counting changed'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Rollback scan fixtures';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF EXISTS(SELECT 1 FROM students WHERE id=sid) OR EXISTS(SELECT 1 FROM invoices WHERE id IN(inv,inv2)) THEN RAISE EXCEPTION 'Fixtures persisted'; END IF;
 RAISE NOTICE 'PASS: credit stays used first; excess queued once; branch access scoped; review credited once; shared transfer/exact/shortage cases correct; fixtures rolled back';
END $tests$;
