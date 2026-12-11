CREATE OR REPLACE FUNCTION public.hello_add_membership_to_invoice(p_session_id uuid, p_student_id uuid, p_invoice_id uuid, p_tier text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_branch text; v_country text; v_inv record; v_prod record; v_price numeric; v_tax numeric; v_id uuid;
BEGIN
  IF NOT _validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
  SELECT s.branch_id, b.country INTO v_branch, v_country FROM students s LEFT JOIN branches b ON b.id = s.branch_id WHERE s.id = p_student_id;
  IF lower(coalesce(v_country,'')) <> 'singapore' THEN RAISE EXCEPTION 'Membership is for Singapore branches'; END IF;
  IF EXISTS (SELECT 1 FROM student_memberships WHERE student_id = p_student_id AND membership_year = 2027) THEN RAISE EXCEPTION 'A 2027 membership is already on record'; END IF;
  SELECT * INTO v_inv FROM invoices WHERE id = p_invoice_id AND student_id = p_student_id FOR UPDATE;
  IF v_inv.id IS NULL OR lower(coalesce(v_inv.status,'')) IN ('paid','verified','cancelled','refunded','void') THEN RAISE EXCEPTION 'Invoice is not open for changes'; END IF;
  IF EXISTS (SELECT 1 FROM payments WHERE invoice_id = v_inv.id AND coalesce(verification_status,'pending') <> 'rejected') THEN RAISE EXCEPTION 'Invoice already has a payment'; END IF;
  IF EXISTS (SELECT 1 FROM invoice_items ii LEFT JOIN products pr ON pr.id = ii.product_id
     WHERE ii.invoice_id = v_inv.id AND (pr.metadata ? 'membership_tier' OR ii.metadata ? 'membership_tier' OR ii.description ILIKE '%membership%')) THEN
    RAISE EXCEPTION 'This invoice already includes a membership';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM invoice_items ii JOIN term_calendars t ON t.id::text = ii.metadata->>'term_id'
     JOIN products pr ON pr.id = ii.product_id JOIN product_categories pc ON pc.id = pr.category_id
     WHERE ii.invoice_id = v_inv.id AND pc.name = 'Classes' AND extract(year FROM t.start_date) = 2027) THEN RAISE EXCEPTION 'Not a 2027 class invoice'; END IF;
  PERFORM _prepay_cleanup(ARRAY[v_inv.id]);
  PERFORM _prepay_revert(h.id) FROM hello_prepay_adjustments h WHERE h.invoice_id = v_inv.id;
  PERFORM _membership_adj_revert(h.id) FROM hello_membership_adjustments h WHERE h.invoice_id = v_inv.id;
  SELECT id, name INTO v_prod FROM products WHERE metadata->>'membership_tier' = p_tier AND (metadata->>'membership_year')::int = 2027 LIMIT 1;
  IF v_prod.id IS NULL THEN RAISE EXCEPTION 'Unknown membership'; END IF;
  v_price := _membership_price(v_branch, p_tier);
  v_tax := round(v_price - v_price / 1.09, 2);
  INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
  VALUES (v_inv.id, v_prod.id, v_prod.name, 1, v_price, 9, v_tax, v_price,
    jsonb_build_object('membership_tier', p_tier, 'membership_year', 2027, 'gst_included', true, 'source', 'hello_pay'), 'public_hello_chat_membership', 'public_hello_chat_membership')
  RETURNING id INTO v_id;
  UPDATE invoices SET subtotal = round(coalesce(subtotal,0) + v_price - v_tax, 2), tax_amount = round(coalesce(tax_amount,0) + v_tax, 2),
    total_amount = round(coalesce(total_amount,0) + v_price, 2), updated_at = now() WHERE id = v_inv.id;
  INSERT INTO hello_membership_adjustments (session_id, invoice_id, item_id, amount, tax) VALUES (p_session_id, v_inv.id, v_id, v_price, v_tax);
  PERFORM recalc_invoice_from_payments(v_inv.id);
  RETURN (SELECT jsonb_build_object('invoice_id', id, 'invoice_number', invoice_number, 'balance_due', balance_due) FROM invoices WHERE id = v_inv.id);
END $$;