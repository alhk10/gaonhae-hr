CREATE OR REPLACE FUNCTION public._gp_sync_line(p_product uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM limited_edition_products WHERE product_id = p_product)
      OR EXISTS (SELECT 1 FROM products p JOIN product_categories c ON c.id = p.category_id
                 WHERE p.id = p_product AND c.name IN ('Uniforms & Apparels', 'Protection Guards & Accessories'));
$$;
REVOKE ALL ON FUNCTION public._gp_sync_line(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._le_sync_invoice(p_inv uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_inv record; v_st record; v_items jsonb; v_sub numeric; v_tax numeric; v_tot numeric; v_status text;
BEGIN
  SELECT * INTO v_inv FROM invoices WHERE id = p_inv;
  IF NOT FOUND THEN DELETE FROM guards_purchases WHERE invoice_id = p_inv AND notes = 'Staff invoice'; RETURN; END IF;
  IF EXISTS (SELECT 1 FROM guards_purchases WHERE invoice_id = p_inv AND COALESCE(notes, '') <> 'Staff invoice') THEN RETURN; END IF;
  SELECT jsonb_agg(jsonb_build_object(
      'key', CASE WHEN l.id IS NOT NULL
                  THEN 'le:' || l.id || ':' || COALESCE(ii.metadata->>'design', '') || ':' || COALESCE(NULLIF(ii.metadata->>'size', ''), ii.size_variant, '')
                  ELSE 'inv:' || ii.id END,
      'label', ii.description, 'product_id', ii.product_id, 'qty', ii.quantity,
      'unit_price_inc', CASE WHEN l.id IS NOT NULL THEN ii.unit_price
                             ELSE round(ii.total_amount / NULLIF(ii.quantity, 0), 2) END,
      'design', ii.metadata->>'design', 'size', COALESCE(NULLIF(ii.metadata->>'size', ''), ii.size_variant)) ORDER BY ii.created_at),
    SUM(round(ii.unit_price * ii.quantity, 2)), SUM(COALESCE(ii.tax_amount, 0)), SUM(ii.total_amount)
  INTO v_items, v_sub, v_tax, v_tot
  FROM invoice_items ii LEFT JOIN limited_edition_products l ON l.product_id = ii.product_id
  WHERE ii.invoice_id = p_inv AND _gp_sync_line(ii.product_id);
  IF v_items IS NULL OR v_inv.student_id IS NULL THEN
    DELETE FROM guards_purchases WHERE invoice_id = p_inv AND notes = 'Staff invoice'; RETURN;
  END IF;
  SELECT * INTO v_st FROM students WHERE id = v_inv.student_id;
  v_status := CASE WHEN v_inv.status IN ('paid', 'verified') THEN 'verified' WHEN v_inv.status = 'cancelled' THEN 'cancelled' ELSE 'pending_verification' END;
  UPDATE guards_purchases SET items = v_items, subtotal = v_sub, gst_amount = v_tax, total = v_tot, sale_status = v_status,
    matched_student_id = v_inv.student_id, branch_id = COALESCE(v_inv.issued_at_branch, v_inv.branch_id), updated_at = now()
  WHERE invoice_id = p_inv AND notes = 'Staff invoice';
  IF NOT FOUND THEN
    INSERT INTO guards_purchases (first_name, last_name, date_of_birth, branch_id, gender, current_belt, email, phone, items,
      subtotal, gst_amount, total, payment_method, sale_status, matched_student_id, invoice_id, notes)
    VALUES (COALESCE(v_st.first_name, ''), COALESCE(v_st.last_name, ''), v_st.date_of_birth, COALESCE(v_inv.issued_at_branch, v_inv.branch_id),
      v_st.gender, v_st.current_belt, v_st.email, v_st.phone, v_items, v_sub, v_tax, v_tot, 'invoice', v_status, v_inv.student_id, p_inv, 'Staff invoice');
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public._le_items_after()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_inv uuid := COALESCE(NEW.invoice_id, OLD.invoice_id); v_notes text; v_ref text;
BEGIN
  IF NOT (_gp_sync_line(COALESCE(NEW.product_id, OLD.product_id)) OR _gp_sync_line(COALESCE(OLD.product_id, NEW.product_id))) THEN RETURN NULL; END IF;
  SELECT notes INTO v_notes FROM invoices WHERE id = v_inv;
  IF v_notes LIKE 'Created from guards purchase %' THEN
    v_ref := btrim(substring(v_notes from 'Created from guards purchase (\S+)'));
    DELETE FROM guards_purchases WHERE invoice_id = v_inv AND notes = 'Staff invoice';
    UPDATE guards_purchases SET invoice_id = v_inv
     WHERE invoice_id IS NULL AND (reference_number = v_ref OR id::text = v_ref)
       AND NOT EXISTS (SELECT 1 FROM guards_purchases g2 WHERE g2.invoice_id = v_inv);
    RETURN NULL;
  END IF;
  UPDATE invoices SET updated_at = now() WHERE id = v_inv;
  PERFORM _le_sync_invoice(v_inv);
  RETURN NULL;
END $function$;

-- Backfill staff invoices since 1 April 2026 (no stock moves: sync only writes order records)
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT DISTINCT i.id FROM invoices i JOIN invoice_items ii ON ii.invoice_id = i.id
           WHERE i.created_at >= '2026-04-01' AND i.status <> 'cancelled' AND i.student_id IS NOT NULL
             AND _gp_sync_line(ii.product_id)
             AND COALESCE(i.notes, '') NOT LIKE 'Created from guards purchase %'
             AND NOT EXISTS (SELECT 1 FROM guards_purchases g WHERE g.invoice_id = i.id)
  LOOP PERFORM _le_sync_invoice(r.id); END LOOP;
END $$;