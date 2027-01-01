-- Verify a copy of the real pending request; all test records roll back.
DO $tests$
DECLARE original invoice_action_requests%ROWTYPE; template invoices%ROWTYPE; inv uuid:=gen_random_uuid(); req uuid:=gen_random_uuid();
  pass text:=gen_random_uuid()::text; payload text; row invoice_items%ROWTYPE; old_id text; new_id text; map jsonb:='{}'; credits jsonb; result text;
BEGIN
 SELECT * INTO original FROM invoice_action_requests WHERE invoice_number='INV-202701-0002' AND status='pending' AND request_data->>'origin'='early_2027_exception';
 IF original.id IS NULL THEN RAISE EXCEPTION 'Expected adjustment request missing'; END IF;
 SELECT * INTO template FROM invoices WHERE id=original.invoice_id;
 SELECT jsonb_agg(to_jsonb(c) ORDER BY id) INTO credits FROM student_credits c WHERE student_id=template.student_id;
 BEGIN
  INSERT INTO invoices SELECT * FROM jsonb_populate_record(NULL::invoices,to_jsonb(template)||jsonb_build_object('id',inv,'invoice_number','INV-EARLY-APPROVAL-'||inv,'amount_paid',0,'balance_due',template.total_amount,'status','unpaid'));
  payload:=replace(original.request_data::text,template.id::text,inv::text);
  FOR row IN SELECT * FROM invoice_items WHERE invoice_id=template.id LOOP
   old_id:=row.id::text; new_id:=gen_random_uuid()::text;
   map:=map||jsonb_build_object(old_id,new_id); payload:=replace(payload,old_id,new_id);
  END LOOP;
  FOR row IN SELECT * FROM invoice_items WHERE invoice_id=template.id LOOP
   row.id:=(map->>row.id::text)::uuid; row.invoice_id:=inv;
   IF row.metadata->>'discount_for_item' IS NOT NULL THEN row.metadata:=row.metadata||jsonb_build_object('discount_for_item',map->>(row.metadata->>'discount_for_item')); END IF;
   INSERT INTO invoice_items SELECT row.*;
  END LOOP;
  INSERT INTO payments(invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status,verified_by)
    VALUES(inv,'PAY-EARLY-APPROVAL-'||inv,'cash',template.total_amount,'2027-01-01',true,'verified','rollback-test');
  INSERT INTO invoice_action_requests SELECT * FROM jsonb_populate_record(NULL::invoice_action_requests,to_jsonb(original)||jsonb_build_object('id',req,'invoice_id',inv,'invoice_number','INV-EARLY-APPROVAL-'||inv,'request_data',payload::jsonb));
  INSERT INTO access_unlock_passwords(password_hash,branch_id,label,view_only) VALUES(encode(extensions.digest(pass,'sha256'),'hex'),NULL,'Rollback only',false);
  result:=access_invoice_edit_decide(pass,req,true);
  IF result<>'applied' OR (SELECT total_amount FROM invoices WHERE id=inv)<>560 OR (SELECT amount_paid FROM invoices WHERE id=inv)<>570
    OR (SELECT balance_due FROM invoices WHERE id=inv)<>0 THEN RAISE EXCEPTION 'Approval totals or payment history wrong'; END IF;
  IF (SELECT count(*) FROM invoice_items WHERE invoice_id=inv AND metadata->>'discount_kind'='early_2027')<>1
    OR (SELECT count(*) FROM invoice_action_requests WHERE invoice_id=inv AND action_type='overpayment_credit' AND status='pending' AND (request_data->>'amount')::numeric=10)<>1 THEN RAISE EXCEPTION 'Approved adjustment did not queue exactly one S$10 request'; END IF;
  PERFORM convert_invoice_edit_overpayment_to_credit(inv,'rollback-test');
  IF (SELECT count(*) FROM invoice_action_requests WHERE invoice_id=inv AND action_type='overpayment_credit')<>1 THEN RAISE EXCEPTION 'Retry duplicated overpayment'; END IF;
  IF (SELECT jsonb_agg(to_jsonb(c) ORDER BY id) FROM student_credits c WHERE student_id=template.student_id) IS DISTINCT FROM credits THEN RAISE EXCEPTION 'Approval automatically issued credit'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback tests passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'early_payment_adjustment_approval: real request copy applied, S$10 queued once, no credit issued; test records rolled back'; END;
 IF EXISTS(SELECT 1 FROM invoices WHERE id=inv) OR (SELECT status FROM invoice_action_requests WHERE id=original.id)<>'pending' THEN RAISE EXCEPTION 'Test changed live data'; END IF;
END $tests$;