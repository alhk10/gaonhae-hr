
REVOKE EXECUTE ON FUNCTION public._membership_from_item() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._membership_t1_invoice(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._membership_price(text, text, date) FROM public, anon, authenticated;

DO $$
DECLARE r record; v_ep2 uuid; v_sub numeric; v_tax numeric;
BEGIN
  SELECT id INTO v_ep2 FROM products WHERE metadata->>'discount_kind'='early_2027' LIMIT 1;
  FOR r IN
    SELECT DISTINCT i.id inv_id, ii.id item_id, ii.metadata->>'term_id' term_id
    FROM invoices i JOIN branches b ON b.id = i.branch_id
    JOIN invoice_items ii ON ii.invoice_id = i.id
    JOIN term_calendars t ON t.id::text = ii.metadata->>'term_id'
    JOIN invoice_items e ON e.invoice_id = i.id AND e.metadata->>'discount_kind' = 'early' AND e.metadata->>'discount_for_item' = ii.id::text
    WHERE lower(b.country) = 'singapore' AND t.start_date BETWEEN DATE '2027-01-01' AND DATE '2027-02-28'
      AND i.status = 'draft' AND coalesce(i.amount_paid,0) = 0
      AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id)
      AND NOT EXISTS (SELECT 1 FROM invoice_items x WHERE x.invoice_id = i.id AND x.metadata->>'discount_kind' = 'early_2027' AND x.metadata->>'discount_for_item' = ii.id::text)
      AND abs(coalesce(i.total_amount,0) - (coalesce(i.subtotal,0) + coalesce(i.tax_amount,0))) < 0.01
  LOOP
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (r.inv_id, v_ep2, '2027 Early Payment Discount', 1, -10, 0, 0, -10,
      jsonb_build_object('discount_kind','early_2027','discount_for_item', r.item_id, 'discount_term_id', r.term_id, 'source', 'backfill_2027_early'), 'system', 'system');
    SELECT subtotal - 10 INTO v_sub FROM invoices WHERE id = r.inv_id;
    v_tax := CASE WHEN (SELECT tax_amount FROM invoices WHERE id = r.inv_id) > 0 THEN ceil(round(v_sub * 0.09, 6) * 100) / 100 ELSE 0 END;
    UPDATE invoices SET subtotal = v_sub, tax_amount = v_tax, total_amount = v_sub + v_tax, balance_due = v_sub + v_tax, updated_at = now() WHERE id = r.inv_id;
  END LOOP;
END $$;
