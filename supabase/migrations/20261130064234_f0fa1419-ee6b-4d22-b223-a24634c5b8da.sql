INSERT INTO public.product_categories (id, name, description, sort_order, is_active)
SELECT gen_random_uuid(), 'Discount', 'Early payment and sibling discounts (invoice lines)', 999, true
WHERE NOT EXISTS (SELECT 1 FROM public.product_categories WHERE name = 'Discount');

INSERT INTO public.products (sku, name, description, category_id, base_price, tax_rate, is_active, is_service, metadata)
SELECT 'DISC-' || upper(v.k), v.n, v.d, (SELECT id FROM public.product_categories WHERE name='Discount' LIMIT 1), 0, 0, false, true, jsonb_build_object('discount_kind', v.k, 'hidden', true)
FROM (VALUES ('Early Payment Discount','Full 10/12-week term paid on or before term start','early'),
             ('Sibling Discount','Family discount, 4+ weeks paid','sibling')) v(n,d,k)
WHERE NOT EXISTS (SELECT 1 FROM public.products p WHERE p.metadata->>'discount_kind' = v.k);

CREATE OR REPLACE FUNCTION public._split_line_discounts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_md jsonb := coalesce(NEW.metadata,'{}'::jsonb);
  v_s numeric := 0; v_e numeric := 0; v_d numeric; v_gross numeric; v_total numeric; v_ld jsonb; v_ldv numeric;
  v_sp uuid; v_ep uuid;
BEGIN
  IF v_md ? 'discount_kind' OR v_md ? 'discount_split' THEN RETURN NEW; END IF;
  IF coalesce(v_md->>'sibling_discount','') NOT IN ('','false','0') THEN
    v_s := greatest(coalesce(nullif(v_md->>'sibling_discount_amount','')::numeric, 0), 0);
  END IF;
  IF coalesce(v_md->>'early_payment_discount','') NOT IN ('','false','0') THEN
    v_e := greatest(coalesce(nullif(v_md->>'early_payment_discount_amount','')::numeric, 0), 0);
  END IF;
  v_d := v_s + v_e;
  IF v_d <= 0 THEN RETURN NEW; END IF;
  SELECT id INTO v_sp FROM products WHERE metadata->>'discount_kind'='sibling' LIMIT 1;
  SELECT id INTO v_ep FROM products WHERE metadata->>'discount_kind'='early' LIMIT 1;
  IF v_sp IS NULL OR v_ep IS NULL THEN RETURN NEW; END IF;

  v_gross := round(coalesce(NEW.quantity,1) * coalesce(NEW.unit_price,0), 2);
  v_total := coalesce(NEW.total_amount,0);
  -- Staff path stores the line net of discount: move the discount out of the line.
  IF v_total < v_gross - 0.005 THEN
    v_total := least(v_gross, round(v_total + v_d, 2));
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
DROP TRIGGER IF EXISTS zy_split_line_discounts ON public.invoice_items;
CREATE TRIGGER zy_split_line_discounts AFTER INSERT ON public.invoice_items
FOR EACH ROW EXECUTE FUNCTION public._split_line_discounts();

CREATE OR REPLACE FUNCTION public.sibling_discount_used(p_student_id uuid, p_term_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS (
    SELECT 1 FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
    WHERE i.student_id = p_student_id AND coalesce(i.status,'') NOT IN ('cancelled','refunded')
      AND coalesce((ii.metadata->>'refunded')::boolean,false) = false
      AND (
        (ii.metadata->>'discount_kind' = 'sibling' AND ii.metadata->>'discount_term_id' = p_term_id::text)
        OR (ii.metadata->>'term_id' = p_term_id::text AND (
             coalesce((ii.metadata->'discount_split'->>'sibling')::numeric,0) > 0
          OR coalesce(ii.metadata->>'sibling_discount','') NOT IN ('', 'false', '0')
          OR coalesce((ii.metadata->>'sibling_discount_amount')::numeric,0) > 0
          OR (ii.metadata->>'payment_plan' = 'four_weeks' AND coalesce((ii.metadata->>'plan_discount')::numeric,0) > 0)
          OR coalesce((ii.metadata->>'plan_discount')::numeric,0) >= 20
          OR (ii.metadata->'line_discount'->>'discount_type' = 'amount'
              AND coalesce((ii.metadata->'line_discount'->>'discount_value')::numeric,0) >= 20)))
      )
  );
$$;

-- Server-side check for /hello class-line discounts. Returns allowed (early, sibling).
CREATE OR REPLACE FUNCTION public._hello_allowed_discounts(p_student_id uuid, p_term_id uuid, p_weeks integer, OUT early numeric, OUT sibling numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE t record; v_full integer; v_sib numeric;
BEGIN
  early := 0; sibling := 0;
  IF p_term_id IS NULL THEN RETURN; END IF;
  SELECT start_date, total_weeks INTO t FROM term_calendars WHERE id = p_term_id;
  v_full := coalesce(t.total_weeks, 0);
  IF v_full IN (10,12) AND p_weeks >= v_full AND t.start_date IS NOT NULL
     AND (now() AT TIME ZONE 'Asia/Singapore')::date <= t.start_date THEN early := 10; END IF;
  IF p_weeks >= 4 THEN
    v_sib := public.get_public_sibling_discount(p_student_id);
    IF v_sib > 0 THEN
      IF v_full > 0 AND p_weeks < v_full THEN sibling := least(5, v_sib);
      ELSIF NOT public.sibling_discount_used(p_student_id, p_term_id) THEN sibling := v_sib; END IF;
    END IF;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public._hello_allowed_discounts(uuid,uuid,integer) FROM public, anon, authenticated;