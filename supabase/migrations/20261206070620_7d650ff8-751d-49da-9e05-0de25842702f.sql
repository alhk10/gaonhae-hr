DO $$
DECLARE pw text:=gen_random_uuid()::text; inv uuid; item uuid; target_term uuid; before_inv jsonb; after_inv jsonb; le_inv uuid; le_item uuid; target_size text; before_le jsonb; denied boolean;
BEGIN
 BEGIN
  SELECT i.id,ii.id INTO inv,item FROM invoices i JOIN invoice_items ii ON ii.invoice_id=i.id WHERE i.invoice_number='INV-202611-0436' LIMIT 1;
  IF inv IS NULL THEN RAISE EXCEPTION 'Test invoice unavailable'; END IF;
  INSERT INTO access_unlock_passwords(password_hash,branch_id,label,view_only) VALUES(encode(extensions.digest(pw,'sha256'),'hex'),'balmoral','temporary restricted-edit test',false);
  denied:=false;
  BEGIN PERFORM access_invoice_limited_edit('invalid-test-password',inv,'[]'); EXCEPTION WHEN OTHERS THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Invalid password accepted'; END IF;
  denied:=false;
  BEGIN PERFORM access_invoice_limited_edit(pw,inv,jsonb_build_array(jsonb_build_object('item_id',item,'unit_price',1))); EXCEPTION WHEN OTHERS THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Financial edit accepted'; END IF;
  SELECT jsonb_build_array(total_amount,amount_paid,balance_due,status) INTO before_inv FROM invoices WHERE id=inv;
  SELECT id INTO target_term FROM term_calendars WHERE branch_id='balmoral' AND year=2027 AND term_number=1 LIMIT 1;
  PERFORM access_invoice_limited_edit(pw,inv,jsonb_build_array(jsonb_build_object('item_id',item,'term_id',target_term,'class_slots','[]'::jsonb)));
  IF (SELECT metadata->>'term_id' FROM invoice_items WHERE id=item) IS DISTINCT FROM target_term::text THEN RAISE EXCEPTION 'Term was not saved'; END IF;
  SELECT jsonb_build_array(total_amount,amount_paid,balance_due,status) INTO after_inv FROM invoices WHERE id=inv;
  IF before_inv IS DISTINCT FROM after_inv THEN RAISE EXCEPTION 'Invoice money changed'; END IF;
  SELECT i.id,ii.id,l.sizes[1] INTO le_inv,le_item,target_size FROM invoices i JOIN invoice_items ii ON ii.invoice_id=i.id JOIN limited_edition_products l ON l.product_id=ii.product_id WHERE i.invoice_number='INV-202611-0110' LIMIT 1;
  SELECT jsonb_build_array(total_amount,amount_paid,balance_due,status) INTO before_le FROM invoices WHERE id=le_inv;
  PERFORM access_invoice_limited_edit(pw,le_inv,jsonb_build_array(jsonb_build_object('item_id',le_item,'size',target_size)));
  IF (SELECT size_variant FROM invoice_items WHERE id=le_item) IS DISTINCT FROM target_size THEN RAISE EXCEPTION 'Size was not saved'; END IF;
  IF NOT EXISTS(SELECT 1 FROM guards_purchases g CROSS JOIN LATERAL jsonb_array_elements(g.items) e WHERE g.invoice_id=le_inv AND e->>'size'=target_size) THEN RAISE EXCEPTION 'Linked order size not synced'; END IF;
  IF before_le IS DISTINCT FROM (SELECT jsonb_build_array(total_amount,amount_paid,balance_due,status) FROM invoices WHERE id=le_inv) THEN RAISE EXCEPTION 'Variant edit changed money'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='restricted-edit checks passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'Restricted invoice checks passed; all changes rolled back'; END;
END $$;