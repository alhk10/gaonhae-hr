-- Rollback-only regression check, run as the migration owner.
-- Fixture: EIJI SHIMOKAWA has no 2027 membership; run with the 2026 price lock active.
DO $tests$
DECLARE
 stu uuid:='ec8af9a4-bfb3-49f6-8fbe-2b6e8a66df64'; sid uuid;
 product record; r jsonb; inv uuid; total numeric; before_hash text; after_hash text;
 class_item jsonb:=jsonb_build_object('product_id','6c5daf8d-7022-4735-b1a0-2856b87f5755','description','GST rollback class','quantity',12,'unit_price',48.75,'metadata',jsonb_build_object('term_id','bec204c0-dd4a-47c1-ad3e-71eccb483e95'));
 member_item jsonb;
BEGIN
 SELECT md5(string_agg(to_jsonb(i)::text,'' ORDER BY id)) INTO before_hash FROM invoices i;
 FOR product IN SELECT id,base_price,metadata->>'membership_tier' tier FROM products WHERE metadata->>'membership_year'='2027' AND metadata ? 'membership_tier' LOOP
  BEGIN
   member_item:=jsonb_build_object('product_id',product.id,'description','GST rollback member','quantity',1,'unit_price',product.base_price);
   r:=create_access_invoice(jsonb_build_object('student_id',stu,'branch_id','balmoral','tax_included',false,'items',jsonb_build_array(member_item)));
   inv:=(r->>'invoice_id')::uuid;
   SELECT total_amount INTO total FROM invoices WHERE id=inv;
   IF total IS DISTINCT FROM product.base_price THEN RAISE EXCEPTION 'Standalone staff membership %: %',product.tier,total; END IF;
   RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Undo standalone trial';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
  BEGIN
   r:=create_access_invoice(jsonb_build_object('student_id',stu,'branch_id','balmoral','tax_included',false,'items',jsonb_build_array(class_item,member_item)));
   inv:=(r->>'invoice_id')::uuid;
   SELECT total_amount INTO total FROM invoices WHERE id=inv;
   IF total IS DISTINCT FROM 637.65+product.base_price THEN RAISE EXCEPTION 'Combined staff membership %: %',product.tier,total; END IF;
   RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Undo combined staff trial';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
  BEGIN
   INSERT INTO public_chat_sessions(branch_id,matched_student_id,first_name) VALUES('balmoral',stu,'GST ROLLBACK TEST') RETURNING id INTO sid;
   r:=create_access_invoice(jsonb_build_object('student_id',stu,'branch_id','balmoral','tax_included',false,'items',jsonb_build_array(class_item)));
   inv:=(r->>'invoice_id')::uuid;
   PERFORM hello_add_membership_to_invoice(sid,stu,inv,product.tier);
   SELECT total_amount INTO total FROM invoices WHERE id=inv;
   IF total IS DISTINCT FROM 637.65+product.base_price THEN RAISE EXCEPTION 'Hello Pay membership %: %',product.tier,total; END IF;
   PERFORM hello_apply_prepay_discount(sid,stu,ARRAY[inv]);
   SELECT total_amount INTO total FROM invoices WHERE id=inv;
   IF total IS DISTINCT FROM 615.85+product.base_price THEN RAISE EXCEPTION 'Hello early membership %: %',product.tier,total; END IF;
   PERFORM _membership_adj_revert(id) FROM hello_membership_adjustments WHERE invoice_id=inv;
   SELECT total_amount INTO total FROM invoices WHERE id=inv;
   IF total IS DISTINCT FROM 637.65 THEN RAISE EXCEPTION 'Hello Back restoration %: %',product.tier,total; END IF;
   IF EXISTS(SELECT 1 FROM hello_prepay_adjustments WHERE invoice_id=inv) THEN RAISE EXCEPTION 'Prepay adjustment remained'; END IF;
   RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Undo hello trial';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
 END LOOP;
 SELECT md5(string_agg(to_jsonb(i)::text,'' ORDER BY id)) INTO after_hash FROM invoices i;
 IF before_hash IS DISTINCT FROM after_hash THEN RAISE EXCEPTION 'Existing invoices changed'; END IF;
 RAISE NOTICE 'PASS: four tiers standalone/combined staff, hello Pay/prepay/Back; no invoice persisted';
END $tests$;