-- All fixtures and effects are rolled back, including notifications.
DO $$
DECLARE tag text := 'REQUEST-LINK-'||gen_random_uuid(); pw text := 'test-'||gen_random_uuid(); sid uuid; branch text; inv uuid; req uuid; r invoice_deletion_requests%ROWTYPE; data jsonb; name text; n int;
BEGIN
 BEGIN
  SELECT id,branch_id,trim(concat_ws(' ',first_name,last_name)) INTO sid,branch,name FROM students WHERE branch_id IS NOT NULL ORDER BY id LIMIT 1;
  INSERT INTO access_unlock_passwords(password_hash,branch_id,label,view_only) VALUES(encode(extensions.digest(pw,'sha256'),'hex'),'*',tag,false);
  INSERT INTO invoices(invoice_number,student_id,branch_id,subtotal,total_amount,balance_due,status) VALUES(tag,sid,branch,100,100,100,'draft') RETURNING id INTO inv;
  req:=submit_access_invoice_deletion_request(inv,'change','test',NULL,pw);
  SELECT * INTO r FROM invoice_deletion_requests WHERE id=req;
  IF r.student_id IS DISTINCT FROM sid OR r.student_name IS DISTINCT FROM name OR r.invoice_number IS DISTINCT FROM tag OR r.invoice_total<>100 THEN RAISE EXCEPTION 'Request identity was not saved'; END IF;
  data:=access_pending_approvals(pw);
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(data->'deletions') x WHERE x->>'id'=req::text AND x->>'student_name'=name AND x->>'invoice_number'=tag) THEN RAISE EXCEPTION 'Access did not return names and links'; END IF;
  PERFORM access_delete_draft_invoice(pw,inv,'direct deletion');
  SELECT * INTO r FROM invoice_deletion_requests WHERE id=req;
  IF r.status IS DISTINCT FROM 'superseded' OR r.invoice_id IS NOT NULL OR r.student_id IS DISTINCT FROM sid OR r.student_name IS DISTINCT FROM name OR r.invoice_number IS DISTINCT FROM tag OR r.reviewed_at IS NULL THEN RAISE EXCEPTION 'Direct deletion left a blank pending request'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(access_pending_approvals(pw)->'deletions') x WHERE x->>'id'=req::text) THEN RAISE EXCEPTION 'Obsolete request is still waiting'; END IF;
  -- Both signed-in inserts and password RPCs use the snapshot trigger.
  INSERT INTO invoices(invoice_number,customer_type,customer_name,branch_id,subtotal,total_amount,balance_due,status) VALUES(tag||'-EXT','external','CUSTOMER TEST',branch,50,50,50,'unpaid') RETURNING id INTO inv;
  INSERT INTO invoice_deletion_requests(invoice_id,requested_by,reason,status) VALUES(inv,'test','customer','pending') RETURNING id INTO req;
  data:=access_pending_approvals(pw);
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(data->'deletions') x WHERE x->>'id'=req::text AND x->>'student_name'='CUSTOMER TEST') THEN RAISE EXCEPTION 'Customer name missing'; END IF;
  DELETE FROM invoices WHERE id=inv;
  SELECT * INTO r FROM invoice_deletion_requests WHERE id=req;
  IF r.status IS DISTINCT FROM 'superseded' OR r.student_name IS DISTINCT FROM 'CUSTOMER TEST' THEN RAISE EXCEPTION 'Direct table deletion did not preserve customer'; END IF;
  -- An approved delete retains approved, not superseded; existing refund tests cover money.
  INSERT INTO invoices(invoice_number,student_id,branch_id,subtotal,total_amount,balance_due,status) VALUES(tag||'-APP',sid,branch,100,100,100,'unpaid') RETURNING id INTO inv;
  req:=submit_access_invoice_deletion_request(inv,'approve','test',NULL,pw);
  PERFORM access_invoice_deletion_decide(pw,req,true,false);
  SELECT * INTO r FROM invoice_deletion_requests WHERE id=req;
  IF r.status IS DISTINCT FROM 'approved' OR r.student_id IS DISTINCT FROM sid OR r.invoice_number IS DISTINCT FROM tag||'-APP' THEN RAISE EXCEPTION 'Approval was replaced by superseded'; END IF;
  IF has_function_privilege('anon','public.admin_list_payment_shortages()','EXECUTE') THEN RAISE EXCEPTION 'Anonymous admin shortage access'; END IF;
  BEGIN
   PERFORM access_pending_approvals('wrong-'||tag);
   RAISE EXCEPTION 'Invalid password accepted';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT IN ('All-branch password required','Staff password required') THEN RAISE; END IF; END;
  RAISE EXCEPTION 'request_link_test_rollback';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'request_link_test_rollback' THEN RAISE; END IF; END;
 IF EXISTS(SELECT 1 FROM invoices WHERE invoice_number LIKE tag||'%') OR EXISTS(SELECT 1 FROM access_unlock_passwords WHERE label=tag) THEN RAISE EXCEPTION 'Rollback fixtures remain'; END IF;
END $$;
