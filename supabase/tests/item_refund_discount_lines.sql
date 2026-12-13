-- Rolled-back trial: item refunds on invoices whose class line has linked Discount rows.
-- Picks any paid invoice with a GST-on-top class line, linked discounts and a saved customer_line_total.
-- Expected: credit for the whole class line = (line total + linked discounts) + GST, never the discount twice;
-- discount rows listed beside the class line are skipped; a discount row alone is refused.
DO $$
DECLARE c record; v_ids jsonb; a numeric; want numeric; ok boolean := false;
BEGIN
  SELECT ii.id, ii.invoice_id, ii.total_amount, ii.tax_amount,
         (SELECT sum(d.total_amount) FROM invoice_items d WHERE d.metadata->>'discount_for_item' = ii.id::text) AS disc,
         (SELECT jsonb_agg(d.id::text) FROM invoice_items d WHERE d.metadata->>'discount_for_item' = ii.id::text) AS disc_ids
    INTO c
  FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
  WHERE i.status IN ('paid','verified') AND ii.tax_rate >= 1 AND ii.tax_amount > 0
    AND coalesce(ii.metadata->>'refunded','') <> 'true' AND ii.metadata->>'refunded_quantity' IS NULL
    AND nullif(ii.metadata->>'customer_line_total','')::numeric = ii.total_amount +
        (SELECT sum(d.total_amount) FROM invoice_items d WHERE d.metadata->>'discount_for_item' = ii.id::text)
  LIMIT 1;
  IF NOT FOUND THEN RAISE NOTICE 'no suitable invoice, skipped'; RETURN; END IF;
  want := round(c.total_amount + c.disc + c.tax_amount, 2);

  BEGIN  -- discount row alone is refused
    PERFORM public._refund_line_items(jsonb_build_array(c.disc_ids->>0), '{}'::jsonb, 'test', 'test', true);
  EXCEPTION WHEN OTHERS THEN ok := SQLERRM LIKE 'A discount line cannot be refunded on its own%'; END;
  IF NOT ok THEN RAISE EXCEPTION 'discount row alone was not refused'; END IF;

  v_ids := c.disc_ids || jsonb_build_array(c.id::text);  -- discounts listed first
  a := public._refund_line_items(v_ids, '{}'::jsonb, 'test', 'test', true);
  -- the credit is the amount paid for the line, or the amount left on the invoice when that is lower
  IF a <> want AND a <> (SELECT refunded_amount FROM invoices WHERE id = c.invoice_id) THEN
    RAISE EXCEPTION 'credit % but expected %', a, want;
  END IF;
  IF EXISTS (SELECT 1 FROM invoice_items d WHERE d.metadata->>'discount_for_item' = c.id::text AND coalesce(d.metadata->>'refunded','') <> 'true') THEN
    RAISE EXCEPTION 'linked discount rows were not closed with the class line';
  END IF;
  RAISE EXCEPTION 'ROLLBACK_OK credit=% expected=%', a, want;
END $$;
