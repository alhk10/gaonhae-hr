-- Rollback-only: /hello payments are saved under the payment ID shown on their QR, also with part credit and on retry.
DO $tests$
DECLARE src students; stu uuid:=gen_random_uuid(); sid uuid; a text:=gen_random_uuid()::text; c text:=gen_random_uuid()::text; ra text; rc text; r record; r2 record; prod uuid; due numeric;
BEGIN
 BEGIN
  SELECT s.* INTO src FROM students s JOIN branches b ON b.id=s.branch_id WHERE lower(b.country)='singapore' AND NOT _membership_exempt(s.id) ORDER BY s.created_at DESC LIMIT 1;
  INSERT INTO students SELECT * FROM jsonb_populate_record(null::students,to_jsonb(src)||jsonb_build_object('id',stu,'student_number','STUPAYNOWHELLO','first_name','ZZPAYNOWHELLO','last_name','ROLLBACK','email','paynow-hello@example.com','phone','+6590000098'));
  INSERT INTO public_chat_sessions(first_name,last_name,date_of_birth,branch_id,matched_student_id) SELECT first_name,last_name,date_of_birth,branch_id,id FROM students WHERE id=stu RETURNING id INTO sid;
  SELECT p.id INTO prod FROM products p JOIN product_categories pc ON pc.id=p.category_id WHERE p.is_active AND pc.name NOT IN ('Classes','Grading','Discount') AND NOT coalesce(p.metadata,'{}') ?| ARRAY['membership_tier','guards_package_product','conversion_from'] ORDER BY p.name LIMIT 1;
  due := CASE WHEN _gst_inclusive('Singapore',(now() AT TIME ZONE 'Asia/Singapore')::date) THEN 100 ELSE 109 END;
  INSERT INTO student_credits(student_id,amount,type,description,created_by) VALUES(stu,20,'manual_adjustment','Rollback-only','rollback-test');
  ra:=reserve_payment_reference(a,src.branch_id)->>'reference';
  SELECT * INTO r FROM submit_public_chat_invoice(sid,stu,src.branch_id,'Test',jsonb_build_array(jsonb_build_object('product_id',prod,'qty',1,'unit_price',100)),due,'paynow','rb-hello-1.png',a);
  IF r.payment_number<>ra OR (SELECT amount FROM payments WHERE payment_number=ra)<>due-20 THEN RAISE EXCEPTION 'Purchase saved as %, QR showed %',r.payment_number,ra; END IF;
  SELECT * INTO r2 FROM submit_public_chat_invoice(sid,stu,src.branch_id,'Test',jsonb_build_array(jsonb_build_object('product_id',prod,'qty',1,'unit_price',100)),due,'paynow','rb-hello-1.png',a);
  IF r2.invoice_id<>r.invoice_id OR (SELECT count(*) FROM payments WHERE invoice_id=r.invoice_id)<>2 THEN RAISE EXCEPTION 'Retry duplicated the purchase'; END IF;
  rc:=reserve_payment_reference(c,src.branch_id)->>'reference';
  SELECT * INTO r2 FROM hello_submit_membership_payment(sid,stu,ARRAY[]::uuid[],'silver',NULL,'paynow','rb-hello-3.png',c,100);
  IF (SELECT payment_number FROM payments WHERE invoice_id=r2.invoice_ids[1] AND payment_method='paynow')<>rc THEN RAISE EXCEPTION 'Membership payment lost its ID'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
 IF EXISTS(SELECT 1 FROM students WHERE id=stu) THEN RAISE EXCEPTION 'Fixtures persisted'; END IF;
END $tests$;
