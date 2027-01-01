-- Subtransaction tests: reserved payment IDs, reused receipts and bank matching. Every fixture rolls back.
DO $tests$
DECLARE tpl invoices%ROWTYPE; src students%ROWTYPE; sid uuid:=gen_random_uuid(); inv uuid[]; k int; a text:='rollbk-'||gen_random_uuid(); b text:='rollbk-'||gen_random_uuid(); c text:='rollbk-'||gen_random_uuid();
 ra text; rb text; rc text; j jsonb; p1 uuid:=gen_random_uuid(); p2 uuid:=gen_random_uuid(); p3 uuid:=gen_random_uuid(); p4 uuid:=gen_random_uuid(); p5 uuid:=gen_random_uuid(); p6 uuid:=gen_random_uuid(); p7 uuid:=gen_random_uuid();
 t uuid[]; r payments%ROWTYPE; g1 uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid(); pass text:=gen_random_uuid()::text; s text; before jsonb;
BEGIN
 BEGIN
  SELECT i.* INTO tpl FROM invoices i JOIN branches br ON br.id=i.branch_id WHERE br.country='Singapore' AND i.student_id IS NOT NULL ORDER BY i.created_at DESC LIMIT 1;
  SELECT * INTO src FROM students WHERE id=tpl.student_id;
  INSERT INTO students SELECT * FROM jsonb_populate_record(NULL::students,to_jsonb(src)||jsonb_build_object('id',sid,'student_number','STUPAYNOWROLLBACK','first_name','ZZPAYNOW','last_name','ROLLBACKTEST','email','paynow-rollback@example.com','phone','+6590000012'));
  FOR k IN 1..8 LOOP
   inv[k]:=gen_random_uuid();
   INSERT INTO invoices SELECT * FROM jsonb_populate_record(NULL::invoices,to_jsonb(tpl)||jsonb_build_object('id',inv[k],'invoice_number','INV-PAYNOW-RB-'||k,'student_id',sid,'status','unpaid','subtotal',7000+k,'tax_amount',0,'discount_amount',0,'total_amount',7000+k,'amount_paid',0,'balance_due',7000+k,'created_by','rollback-test','internal_notes',null));
  END LOOP;

  -- Reservation: one ID per checkout, never issued twice, Singapore only.
  j:=reserve_payment_reference(a,tpl.branch_id); ra:=j->>'reference';
  IF ra !~ '^PAY-\d{6}-\d{4,}$' OR j->>'uen'<>'T18LL1687K' THEN RAISE EXCEPTION 'Bad reservation %',j; END IF;
  IF reserve_payment_reference(a,tpl.branch_id)->>'reference'<>ra THEN RAISE EXCEPTION 'Retry changed the payment ID'; END IF;
  IF generate_payment_number()=ra THEN RAISE EXCEPTION 'Reserved number issued again'; END IF;
  rb:=reserve_payment_reference(b,tpl.branch_id)->>'reference'; rc:=reserve_payment_reference(c,tpl.branch_id)->>'reference';
  IF rb=ra OR rc=rb THEN RAISE EXCEPTION 'Two checkouts share an ID'; END IF;
  IF reserve_payment_reference(a||'-au',(SELECT id FROM branches WHERE country='Australia' LIMIT 1)) IS NOT NULL THEN RAISE EXCEPTION 'Australia received a PayNow ID'; END IF;
  BEGIN PERFORM reserve_payment_reference('bad ref;',tpl.branch_id); RAISE EXCEPTION 'Bad ref accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'Invalid checkout reference' THEN RAISE; END IF; END;
  j:=reserve_invoice_payment_reference(inv[8]);
  IF (j->>'amount')::numeric<>7008 OR reserve_invoice_payment_reference(inv[8])->>'reference'<>j->>'reference' THEN RAISE EXCEPTION 'Invoice ID wrong %',j; END IF;
  IF has_table_privilege('anon','payment_references','select') OR has_table_privilege('authenticated','payment_references','select') OR has_table_privilege('authenticated','payment_references','update') THEN RAISE EXCEPTION 'Reservations exposed'; END IF;
  IF has_function_privilege('anon','_claim_payment_reference(jsonb,text,text,uuid)','execute') OR has_function_privilege('authenticated','reconcile_bank_transaction(uuid,boolean)','execute') OR has_function_privilege('anon','reconcile_open_bank_transactions(timestamptz,boolean)','execute') THEN RAISE EXCEPTION 'Internal function exposed'; END IF;

  -- One transfer for two invoices: first payment takes the ID, the second records it. Caller cannot choose it.
  INSERT INTO payments(id,invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,proof_of_payment_url,client_ref,transfer_reference) VALUES
   (p1,inv[1],'','paynow',7001,'2027-01-01',false,'pending','rb-proof-1.png',a||':cash:1','PAY-FAKE'),(p2,inv[2],'','paynow',7002,'2027-01-01',false,'pending','rb-proof-1.png',a||':cash:2',NULL);
  SELECT * INTO r FROM payments WHERE id=p1; IF r.payment_number<>ra OR r.transfer_reference<>ra THEN RAISE EXCEPTION 'Reserved ID not used: %',r.payment_number; END IF;
  SELECT * INTO r FROM payments WHERE id=p2; IF r.payment_number=ra OR r.transfer_reference<>ra THEN RAISE EXCEPTION 'Shared ID wrong'; END IF;
  UPDATE payments SET proof_scan_amount=14003,proof_scan_status='match',proof_scan_details=jsonb_build_object('payment_id',ra,'reference','RBREF1','paid_at','2027-01-01T10:00:00') WHERE id IN(p1,p2);
  IF EXISTS(SELECT 1 FROM payments WHERE id IN(p1,p2) AND NOT is_verified) THEN RAISE EXCEPTION 'Own shared receipt was held'; END IF;

  -- The same receipt in another checkout is held, even when the bank drops the hyphens.
  INSERT INTO payments(id,invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,proof_of_payment_url,client_ref) VALUES(p3,inv[3],'','paynow',7003,'2027-01-01',false,'pending','rb-proof-3.png',b||':cash:3');
  UPDATE payments SET proof_scan_amount=7003,proof_scan_status='match',proof_scan_details=jsonb_build_object('reference','Ref '||replace(ra,'-',''),'paid_at','2027-01-01T11:00:00') WHERE id=p3;
  SELECT * INTO r FROM payments WHERE id=p3;
  IF r.is_verified OR r.proof_scan_status<>'duplicate' OR r.proof_scan_details->>'duplicate_of'<>ra OR NOT (r.proof_scan_details->>'payment_id_used')::boolean THEN RAISE EXCEPTION 'Reused receipt verified'; END IF;

  -- An unused ID from an earlier attempt is accepted.
  INSERT INTO payments(id,invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,proof_of_payment_url,client_ref) VALUES(p4,inv[4],'','paynow',7004,'2027-01-01',false,'pending','rb-proof-4.png','rollbk-other-checkout');
  UPDATE payments SET proof_scan_amount=7004,proof_scan_status='match',proof_scan_details=jsonb_build_object('payment_id',rc,'reference','RBREF4','paid_at','2027-01-01T12:00:00') WHERE id=p4;
  SELECT * INTO r FROM payments WHERE id=p4; IF NOT r.is_verified OR r.transfer_reference<>rc THEN RAISE EXCEPTION 'Earlier unused ID refused'; END IF;

  -- Order form: own ID verifies, then its payment keeps that number; a second order with the same receipt waits.
  c:='rollbk-'||gen_random_uuid(); rc:=reserve_payment_reference(c,tpl.branch_id)->>'reference';
  INSERT INTO guards_purchases(id,reference_number,first_name,last_name,date_of_birth,branch_id,items,subtotal,total,payment_method,proof_url,sale_status,matched_student_id,client_ref)
   VALUES(g1,'GP-RB-1','ZZPAYNOW','ROLLBACKTEST',src.date_of_birth,tpl.branch_id,'[]',7005,7005,'paynow','rb-proof-5.png','pending_verification',sid,c),(g2,'GP-RB-2','ZZPAYNOW','ROLLBACKTEST',src.date_of_birth,tpl.branch_id,'[]',7005,7005,'paynow','rb-proof-6.png','pending_verification',sid,'rollbk-guards-two');
  PERFORM record_proof_scan('guards',g1,'match',7005,jsonb_build_object('payment_id',rc,'paid_at','2027-01-01T13:00:00'));
  PERFORM record_proof_scan('guards',g2,'match',7005,jsonb_build_object('payment_id',rc,'paid_at','2027-01-01T13:00:00'));
  IF (SELECT sale_status FROM guards_purchases WHERE id=g1)<>'verified' THEN RAISE EXCEPTION 'Own order not verified'; END IF;
  IF (SELECT sale_status FROM guards_purchases WHERE id=g2)<>'pending_verification' THEN RAISE EXCEPTION 'Reused order receipt verified'; END IF;
  UPDATE guards_purchases SET invoice_id=inv[5] WHERE id=g1;
  SELECT * INTO r FROM payments WHERE invoice_id=inv[5]; IF r.payment_number IS DISTINCT FROM rc THEN RAISE EXCEPTION 'Order payment lost its ID: %',r.payment_number; END IF;

  -- Bank matching.
  FOR k IN 1..7 LOOP t[k]:=gen_random_uuid(); END LOOP;
  INSERT INTO bank_transactions(id,source,gmail_message_id,txn_ref,amount,currency,received_at,payer_name,method,status) VALUES
   (t[1],'anext_email','rb-1','RB20270101A',14003,'SGD','2027-01-01T10:02:00+08','RB PAYER ONE','PAYNOW','unmatched'),
   (t[2],'anext_email','rb-2','RB20270101B',7004,'SGD','2027-01-01T12:10:00+08','RB PAYER TWO','PAYNOW','unmatched'),
   (t[3],'anext_email','rb-3','RB20270101C',7003,'SGD','2027-01-01T11:00:00+08','RB PAYER THREE','PAYNOW','unmatched'),
   (t[4],'anext_email','rb-4','RB20270101D',7005,'SGD','2027-01-01T13:01:00+08','RB PAYER FOUR','PAYNOW','unmatched');
  SELECT to_jsonb(p)-'updated_at' INTO before FROM payments p WHERE id=p1;
  s:=reconcile_bank_transaction(t[1]);
  IF s<>'matched' OR (SELECT count(*) FROM bank_transaction_payments WHERE txn_id=t[1])<>2 THEN RAISE EXCEPTION 'Shared transfer not confirmed: %',(SELECT status_reason FROM bank_transactions WHERE id=t[1]); END IF;
  IF (SELECT to_jsonb(p)-'updated_at' FROM payments p WHERE id=p1)<>before THEN RAISE EXCEPTION 'Confirmed payment was changed'; END IF;
  IF EXISTS(SELECT 1 FROM bank_payer_aliases WHERE payer_name='RB PAYER ONE') THEN RAISE EXCEPTION 'Time match taught a payer'; END IF;
  IF reconcile_bank_transaction(t[2])='matched' THEN RAISE EXCEPTION 'Ten minutes apart matched'; END IF;
  s:=reconcile_bank_transaction(t[3]);
  IF s='matched' OR (SELECT is_verified FROM payments WHERE id=p3) THEN RAISE EXCEPTION 'Held receipt verified by bank'; END IF;
  -- Receipt saved on the order form counts for its payment.
  IF reconcile_bank_transaction(t[4])<>'matched' THEN RAISE EXCEPTION 'Order receipt not confirmed: %',(SELECT status_reason FROM bank_transactions WHERE id=t[4]); END IF;

  -- Two transfers and two payments, same amount, same minute: nobody guesses.
  INSERT INTO payments(id,invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,verified_by,proof_of_payment_url,proof_scan_amount,proof_scan_status,proof_scan_details) VALUES
   (p5,inv[6],'PAY-RB-5','paynow',7006,'2027-01-01',true,'verified','rollback-test','rb-proof-7.png',7006,'match','{"paid_at":"2027-01-01T14:00:00"}'),
   (p6,inv[7],'PAY-RB-6','paynow',7006,'2027-01-01',true,'verified','rollback-test','rb-proof-8.png',7006,'match','{"paid_at":"2027-01-01T14:01:00+08:00"}');
  INSERT INTO bank_transactions(id,source,gmail_message_id,txn_ref,amount,currency,received_at,payer_name,method,status) VALUES
   (t[5],'anext_email','rb-5','RB20270101E',7006,'SGD','2027-01-01T14:00:00+08','RB PAYER FIVE','PAYNOW','unmatched'),(t[6],'anext_email','rb-6','RB20270101F',7006,'SGD','2027-01-01T14:01:00+08','RB PAYER SIX','PAYNOW','unmatched');
  IF reconcile_bank_transaction(t[5])<>'review' OR reconcile_bank_transaction(t[6])<>'review' THEN RAISE EXCEPTION 'Ambiguous transfers were matched'; END IF;

  -- Staff can link an already verified payment; unlinking stops automatic relinking.
  INSERT INTO access_unlock_passwords(password_hash,branch_id,label,view_only) VALUES(encode(extensions.digest(pass,'sha256'),'hex'),'*','Rollback only',false);
  PERFORM access_bank_allocate(pass,t[5],jsonb_build_array(jsonb_build_object('payment_id',p5)));
  IF (SELECT verified_by FROM payments WHERE id=p5)<>'rollback-test' OR (SELECT status FROM bank_transactions WHERE id=t[5])<>'matched' THEN RAISE EXCEPTION 'Staff link changed the payment'; END IF;
  PERFORM access_bank_unmatch(pass,t[1]);
  IF reconcile_bank_transaction(t[1])='matched' THEN RAISE EXCEPTION 'Unlinked transfer linked itself again'; END IF;
  j:=access_bank_transactions(pass,NULL,'2027-01-01','2027-01-01');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(j->'rows') x WHERE x->>'id'=t[1]::text AND x->>'status_reason'='Unlinked by staff') THEN RAISE EXCEPTION 'Unlink reason lost'; END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(access_bank_manual_search(pass,t[1],'2026-12-30','2027-01-02',NULL,NULL,ra)) x WHERE x->>'payment_number'=ra) THEN RAISE EXCEPTION 'Search by payment ID failed'; END IF;

  -- Parent changed the amount. Short: stays with the shortage approval. Extra: confirmed at the recorded amount.
  DELETE FROM bank_transaction_payments WHERE payment_id IN(p5); DELETE FROM payments WHERE id IN(p5,p6);
  INSERT INTO payments(id,invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,proof_of_payment_url,proof_scan_amount,proof_scan_status,proof_scan_details) VALUES(p7,inv[7],'PAY-RB-7','paynow',7007,'2027-01-01',false,'pending','rb-proof-9.png',6900,'mismatch','{"paid_at":"2027-01-01T15:00:00"}');
  INSERT INTO bank_transactions(id,source,gmail_message_id,txn_ref,amount,currency,received_at,payer_name,method,status) VALUES(t[7],'anext_email','rb-7','RB20270101G',6900,'SGD','2027-01-01T15:00:00+08','RB PAYER SEVEN','PAYNOW','unmatched');
  s:=reconcile_bank_transaction(t[7]);
  IF s<>'review' OR (SELECT is_verified FROM payments WHERE id=p7) THEN RAISE EXCEPTION 'Short payment verified'; END IF;
  UPDATE bank_transactions SET amount=7100 WHERE id=t[7];
  UPDATE payments SET proof_scan_amount=7100,is_verified=true,verification_status='verified',verified_by='rollback-test' WHERE id=p7;
  s:=reconcile_bank_transaction(t[7]);
  IF s<>'matched' OR (SELECT amount FROM payments WHERE id=p7)<>7007 THEN RAISE EXCEPTION 'Extra payment not confirmed at the recorded amount'; END IF;
  IF NOT EXISTS(SELECT 1 FROM invoice_action_requests WHERE invoice_id=inv[7] AND action_type='overpayment_credit' AND status='pending') THEN RAISE EXCEPTION 'Extra amount not queued for credit approval'; END IF;

  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Rollback fixtures';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF EXISTS(SELECT 1 FROM students WHERE id=sid) OR EXISTS(SELECT 1 FROM bank_transactions WHERE gmail_message_id LIKE 'rb-%') OR EXISTS(SELECT 1 FROM payment_references WHERE client_ref LIKE 'rollbk-%') THEN RAISE EXCEPTION 'Fixtures persisted'; END IF;
 RAISE NOTICE 'PASS';
END $tests$;
