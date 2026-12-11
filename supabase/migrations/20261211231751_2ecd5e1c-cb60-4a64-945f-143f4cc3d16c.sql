CREATE OR REPLACE FUNCTION public._split_line_discounts()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_md jsonb := coalesce(NEW.metadata,'{}'::jsonb);
  v_s numeric := 0; v_e numeric := 0; v_e2 numeric := 0; v_d numeric; v_gross numeric; v_total numeric; v_ld jsonb; v_ldv numeric; v_given numeric;
  v_sp uuid; v_ep uuid; v_ep2 uuid; v_tstart date; v_tax numeric := coalesce(NEW.tax_amount,0); v_with_tax boolean := false;
BEGIN
  IF v_md ? 'discount_kind' OR v_md ? 'discount_split' THEN RETURN NEW; END IF;
  IF coalesce(v_md->>'sibling_discount','') NOT IN ('','false','0') THEN
    v_s := greatest(coalesce(nullif(v_md->>'sibling_discount_amount','')::numeric, 0), 0);
  END IF;
  IF coalesce(v_md->>'early_payment_discount','') NOT IN ('','false','0') THEN
    v_e := greatest(coalesce(nullif(v_md->>'early_payment_discount_amount','')::numeric, 0), 0);
  END IF;
  IF v_s + v_e <= 0 THEN RETURN NEW; END IF;
  SELECT id INTO v_sp FROM products WHERE metadata->>'discount_kind'='sibling' LIMIT 1;
  SELECT id INTO v_ep FROM products WHERE metadata->>'discount_kind'='early' LIMIT 1;
  SELECT id INTO v_ep2 FROM products WHERE metadata->>'discount_kind'='early_2027' LIMIT 1;
  IF v_sp IS NULL OR v_ep IS NULL THEN RETURN NEW; END IF;

  v_gross := round(coalesce(NEW.quantity,1) * coalesce(NEW.unit_price,0), 2);
  v_total := coalesce(NEW.total_amount,0);
  -- Staff invoices store line total = net after discount + GST. Compare the net part.
  IF v_tax > 0 AND v_total > v_gross + 0.005 AND v_total - v_tax < v_gross - 0.005 THEN
    v_with_tax := true; v_total := v_total - v_tax;
  END IF;
  IF v_total < v_gross - 0.005 THEN
    v_given := round(v_gross - v_total, 2);
    v_e := least(v_e, v_given);
    v_s := least(v_s, v_given - v_e);
    v_d := v_s + v_e;
    IF v_d <= 0 THEN RETURN NEW; END IF;
    v_total := round(v_total + v_d, 2);
    v_ld := v_md->'line_discount';
    IF v_ld IS NOT NULL AND coalesce(v_ld->>'discount_type', v_ld->>'type') = 'amount' THEN
      v_ldv := coalesce(nullif(coalesce(v_ld->>'discount_value', v_ld->>'value'),'')::numeric,0) - v_d;
      IF v_ldv > 0.004 THEN v_md := jsonb_set(v_md, '{line_discount}', jsonb_build_object('discount_type','amount','discount_value', round(v_ldv,2)));
      ELSE v_md := v_md - 'line_discount'; END IF;
    END IF;
  END IF;
  IF v_with_tax THEN v_total := v_total + v_tax; END IF;
  IF v_e > 0 AND v_ep2 IS NOT NULL THEN
    BEGIN SELECT start_date INTO v_tstart FROM term_calendars WHERE id = nullif(v_md->>'term_id','')::uuid; EXCEPTION WHEN others THEN v_tstart := NULL; END;
    IF _is_2027_t1(v_tstart) AND v_e > _early_base((SELECT branch_id::text FROM invoices WHERE id = NEW.invoice_id)) THEN
      v_e2 := least(10, v_e - _early_base((SELECT branch_id::text FROM invoices WHERE id = NEW.invoice_id))); v_e := v_e - v_e2;
    END IF;
  END IF;
  v_md := (v_md - 'manual_early' - 'sibling_discount' - 'sibling_discount_amount' - 'early_payment_discount' - 'early_payment_discount_amount')
          || jsonb_build_object('discount_split', jsonb_build_object('sibling', v_s, 'early', v_e, 'early_2027', v_e2));
  UPDATE invoice_items SET total_amount = v_total, metadata = v_md WHERE id = NEW.id;

  IF v_e > 0 THEN
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (NEW.invoice_id, v_ep, 'Early Payment Discount', 1, -v_e, 0, 0, -v_e,
      jsonb_build_object('discount_kind','early','discount_for_item',NEW.id,'discount_term_id',v_md->>'term_id','source',v_md->>'source') || CASE WHEN coalesce(NEW.metadata->>'manual_early','')='true' THEN jsonb_build_object('manual_early',true) ELSE '{}'::jsonb END, NEW.created_by, NEW.created_by);
  END IF;
  IF v_e2 > 0 THEN
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (NEW.invoice_id, v_ep2, '2027 Early Payment Discount', 1, -v_e2, 0, 0, -v_e2,
      jsonb_build_object('discount_kind','early_2027','discount_for_item',NEW.id,'discount_term_id',v_md->>'term_id','source',v_md->>'source'), NEW.created_by, NEW.created_by);
  END IF;
  IF v_s > 0 THEN
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (NEW.invoice_id, v_sp, 'Sibling Discount', 1, -v_s, 0, 0, -v_s,
      jsonb_build_object('discount_kind','sibling','discount_for_item',NEW.id,'discount_term_id',v_md->>'term_id','source',v_md->>'source'), NEW.created_by, NEW.created_by);
  END IF;
  RETURN NEW;
END $function$;

-- Repair class lines that kept the discount inside and also had separate discount lines.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    WITH cl AS (
      SELECT ii.id, ii.invoice_id, ii.description, ii.quantity*ii.unit_price gross, ii.total_amount, ii.tax_amount,
        CASE WHEN ii.tax_rate>1 THEN ii.tax_rate ELSE ii.tax_rate*100 END rt,
        coalesce((SELECT -sum(d.total_amount) FROM invoice_items d WHERE d.metadata->>'discount_for_item'=ii.id::text),0) disc
      FROM invoice_items ii JOIN invoices i ON i.id=ii.invoice_id
      WHERE i.status<>'cancelled' AND NOT (ii.metadata ? 'discount_kind')
        AND ii.total_amount > ii.quantity*ii.unit_price + 0.005 AND ii.tax_amount>0
        AND EXISTS(SELECT 1 FROM invoice_items d WHERE d.metadata->>'discount_for_item'=ii.id::text))
    SELECT cl.*, ceil(round((gross-disc)*rt,6))/100.0 new_tax FROM cl
  LOOP
    UPDATE invoice_items SET total_amount = round(r.gross + r.new_tax,2), tax_amount = r.new_tax WHERE id = r.id;
    INSERT INTO invoice_change_logs(invoice_id, action, field_name, old_value, new_value, changes, changed_by)
    VALUES (r.invoice_id, 'line_repair', 'class_line_total', r.total_amount::text, round(r.gross + r.new_tax,2)::text,
      jsonb_build_object('item_id', r.id, 'description', r.description, 'old_tax', r.tax_amount, 'new_tax', r.new_tax,
        'reason','Discount was counted inside the class line and again as separate discount lines; invoice total unchanged'), 'system');
  END LOOP;
END $$;