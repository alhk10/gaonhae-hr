-- Rollback-only saved-amount and classification tests.
DO $$
DECLARE tag text:='REPORT-FINANCIAL-'||gen_random_uuid(); b text; prod uuid; disc uuid; comp uuid; sem uuid;
 inv uuid; r record; x numeric; y numeric; t timestamptz;
BEGIN
 BEGIN
 SELECT id INTO b FROM branches WHERE currency='SGD' ORDER BY id LIMIT 1;
 SELECT p.id INTO prod FROM products p JOIN product_categories c ON c.id=p.category_id WHERE c.name='Protection Guards & Accessories' ORDER BY p.id LIMIT 1;
 SELECT p.id INTO disc FROM products p JOIN product_categories c ON c.id=p.category_id WHERE c.name='Discount' ORDER BY p.id LIMIT 1;
 FOR r IN SELECT * FROM (VALUES('GST-exclusive',9::numeric,100::numeric,9::numeric,109::numeric),('GST-inclusive',.09::numeric,109::numeric,9::numeric,109::numeric)) v(label,rate,line_total,tax,invoice_total) LOOP
 INSERT INTO invoices(invoice_number,branch_id,customer_type,customer_name,subtotal,tax_amount,total_amount,balance_due,status) VALUES(tag||r.label,b,'external',tag,100,9,r.invoice_total,r.invoice_total,'unpaid') RETURNING id INTO inv;
 INSERT INTO invoice_items(invoice_id,product_id,description,quantity,unit_price,tax_rate,tax_amount,total_amount) VALUES(inv,prod,r.label,1,100,r.rate,r.tax,r.line_total);
 INSERT INTO payments(invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status) VALUES(inv,tag||r.label,'cash',r.invoice_total,'2026-12-10',true,'verified');
 SELECT sum(amount) INTO x FROM _access_report_rows('2026-12-01','2026-12-31',NULL,tag) WHERE invoice_id=inv;
 IF x IS DISTINCT FROM 109 THEN RAISE EXCEPTION 'Saved GST failed for %: %',r.label,x; END IF;
 END LOOP;
 INSERT INTO invoices(invoice_number,branch_id,customer_type,customer_name,subtotal,total_amount,balance_due,status) VALUES(tag||'discount',b,'external',tag,100,90,90,'unpaid') RETURNING id INTO inv;
 INSERT INTO invoice_items(invoice_id,product_id,description,quantity,unit_price,total_amount) VALUES(inv,prod,'Discounted goods',1,100,100) RETURNING id INTO prod;
 INSERT INTO invoice_items(invoice_id,product_id,description,quantity,unit_price,total_amount,metadata) VALUES(inv,disc,'Linked discount',1,-10,-10,jsonb_build_object('discount_for_item',prod));
 INSERT INTO payments(invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status) VALUES(inv,tag||'discount','cash',90,'2026-12-10',true,'verified');
 SELECT sum(amount) INTO x FROM _access_report_rows('2026-12-01','2026-12-31',NULL,tag) WHERE invoice_id=inv;
 IF x IS DISTINCT FROM 90 THEN RAISE EXCEPTION 'Discount counted twice: %',x; END IF;
 UPDATE invoice_items SET metadata=coalesce(metadata,'{}')||'{"refunded":true}' WHERE id=prod;
 SELECT sum(amount),sum(refund) INTO x,y FROM _access_report_rows('2026-12-01','2026-12-31',NULL,tag) WHERE invoice_id=inv;
 IF x IS DISTINCT FROM 0 OR y IS DISTINCT FROM 90 THEN RAISE EXCEPTION 'Refund separation failed: %, %',x,y; END IF;
 SELECT p.id INTO comp FROM products p JOIN product_categories c ON c.id=p.category_id WHERE c.name='Competition' ORDER BY p.id LIMIT 1;
 SELECT p.id INTO sem FROM products p JOIN product_categories c ON c.id=p.category_id WHERE c.name='Holiday Programmes, Seminars & Courses' ORDER BY p.id LIMIT 1;
 FOR r IN SELECT * FROM (VALUES(comp,'Competitions'),(sem,'Seminars')) v(pid,category) LOOP
 INSERT INTO invoices(invoice_number,branch_id,customer_type,customer_name,subtotal,total_amount,balance_due,status) VALUES(tag||r.category,b,'external',tag,50,50,50,'unpaid') RETURNING id INTO inv;
 INSERT INTO invoice_items(invoice_id,product_id,description,quantity,unit_price,total_amount) VALUES(inv,r.pid,'Report event',1,50,50);
 INSERT INTO payments(invoice_id,payment_number,payment_method,amount,payment_date,is_verified,verification_status) VALUES(inv,tag||r.category,'cash',50,'2026-12-31',true,'verified');
 SELECT sum(amount) INTO x FROM _access_report_rows('2026-12-31','2026-12-31',NULL,tag) WHERE invoice_id=inv AND category=r.category;
 IF x IS DISTINCT FROM 50 THEN RAISE EXCEPTION 'Event payment boundary failed: %',r.category; END IF;
 IF EXISTS(SELECT 1 FROM _access_report_rows('2027-01-01','2027-01-31',NULL,tag) WHERE invoice_id=inv) THEN RAISE EXCEPTION 'Event assigned wrong month'; END IF;
 END LOOP;
 t:=clock_timestamp();PERFORM count(*) FROM _access_report_rows('2026-12-01','2026-12-31',NULL,'');
 IF extract(epoch FROM clock_timestamp()-t)>8 THEN RAISE EXCEPTION 'Report exceeds eight seconds'; END IF;
 RAISE EXCEPTION 'financial_test_rollback';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'financial_test_rollback' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM invoices WHERE invoice_number LIKE tag||'%') THEN RAISE EXCEPTION 'Trial invoices survived'; END IF;
END $$;
