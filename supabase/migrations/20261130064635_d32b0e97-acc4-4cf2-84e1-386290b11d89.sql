CREATE OR REPLACE FUNCTION public._split_line_discounts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_md jsonb := coalesce(NEW.metadata,'{}'::jsonb);
  v_s numeric := 0; v_e numeric := 0; v_d numeric; v_gross numeric; v_total numeric; v_ld jsonb; v_ldv numeric; v_given numeric;
  v_sp uuid; v_ep uuid;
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
  IF v_sp IS NULL OR v_ep IS NULL THEN RETURN NEW; END IF;

  v_gross := round(coalesce(NEW.quantity,1) * coalesce(NEW.unit_price,0), 2);
  v_total := coalesce(NEW.total_amount,0);
  IF v_total < v_gross - 0.005 THEN
    -- Staff path: line stored net of discount. Only move what was actually given.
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
  v_md := (v_md - 'sibling_discount' - 'sibling_discount_amount' - 'early_payment_discount' - 'early_payment_discount_amount')
          || jsonb_build_object('discount_split', jsonb_build_object('sibling', v_s, 'early', v_e));
  UPDATE invoice_items SET total_amount = v_total, metadata = v_md WHERE id = NEW.id;

  IF v_e > 0 THEN
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (NEW.invoice_id, v_ep, 'Early Payment Discount', 1, -v_e, 0, 0, -v_e,
      jsonb_build_object('discount_kind','early','discount_for_item',NEW.id,'discount_term_id',v_md->>'term_id','source',v_md->>'source'), NEW.created_by, NEW.created_by);
  END IF;
  IF v_s > 0 THEN
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (NEW.invoice_id, v_sp, 'Sibling Discount', 1, -v_s, 0, 0, -v_s,
      jsonb_build_object('discount_kind','sibling','discount_for_item',NEW.id,'discount_term_id',v_md->>'term_id','source',v_md->>'source'), NEW.created_by, NEW.created_by);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public._split_line_discounts() FROM public, anon, authenticated;