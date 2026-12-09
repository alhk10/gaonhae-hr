CREATE OR REPLACE FUNCTION public._split_line_discounts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_md jsonb := coalesce(NEW.metadata,'{}'::jsonb);
  v_s numeric := 0; v_e numeric := 0; v_e2 numeric := 0; v_d numeric; v_gross numeric; v_total numeric; v_ld jsonb; v_ldv numeric; v_given numeric;
  v_sp uuid; v_ep uuid; v_ep2 uuid; v_tstart date;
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
  IF v_e > 10 AND v_ep2 IS NOT NULL THEN
    BEGIN SELECT start_date INTO v_tstart FROM term_calendars WHERE id = nullif(v_md->>'term_id','')::uuid; EXCEPTION WHEN others THEN v_tstart := NULL; END;
    IF extract(year FROM v_tstart) = 2027 THEN v_e2 := v_e - 10; v_e := 10; END IF;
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

CREATE OR REPLACE FUNCTION public.hello_apply_prepay_discount(p_session_id uuid, p_student_id uuid, p_invoice_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Singapore')::date;
  inv record; li record; t record; d record;
  v_ep uuid; v_ep2 uuid; v_added uuid[]; v_removed jsonb; v_delta numeric; v_rate numeric; v_incl boolean;
  v_id uuid; v_disc numeric; v_tax numeric; v_changed integer := 0; v_e numeric;
BEGIN
  IF NOT _validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
  PERFORM _prepay_cleanup(p_invoice_ids);
  PERFORM _prepay_revert(h.id) FROM hello_prepay_adjustments h WHERE h.invoice_id = ANY (p_invoice_ids);
  SELECT id INTO v_ep FROM products WHERE metadata->>'discount_kind'='early' LIMIT 1;
  SELECT id INTO v_ep2 FROM products WHERE metadata->>'discount_kind'='early_2027' LIMIT 1;
  IF v_ep IS NULL THEN RETURN 0; END IF;

  FOR inv IN SELECT * FROM invoices WHERE id = ANY (p_invoice_ids) AND student_id = p_student_id
       AND status NOT IN ('cancelled','refunded','paid','verified') FOR UPDATE LOOP
    IF EXISTS (SELECT 1 FROM payments WHERE invoice_id = inv.id AND coalesce(verification_status,'pending') <> 'rejected') THEN CONTINUE; END IF;
    v_added := '{}'; v_removed := '[]'::jsonb; v_delta := 0; v_rate := 0; v_incl := false;
    FOR li IN SELECT ii.* FROM invoice_items ii JOIN products p ON p.id = ii.product_id
               LEFT JOIN product_categories c ON c.id = p.category_id
              WHERE ii.invoice_id = inv.id AND NOT (coalesce(ii.metadata,'{}'::jsonb) ? 'discount_kind')
                AND lower(coalesce(c.name, '')) = 'classes'
                AND nullif(ii.metadata->>'term_id','') IS NOT NULL LOOP
      SELECT start_date, total_weeks INTO t FROM term_calendars WHERE id = (li.metadata->>'term_id')::uuid;
      IF t.start_date IS NULL THEN CONTINUE; END IF;
      v_rate := greatest(v_rate, CASE WHEN coalesce(li.tax_rate,0) < 1 THEN coalesce(li.tax_rate,0) * 100 ELSE li.tax_rate END);
      v_incl := v_incl OR (coalesce(li.tax_amount,0) > 0 AND abs(li.total_amount - round(li.quantity*li.unit_price,2)) < 0.02);
      IF v_today <= t.start_date THEN
        IF coalesce(li.metadata->>'plan','') = 'four_weeks' OR coalesce(t.total_weeks,0) NOT IN (10,12) OR li.quantity < t.total_weeks THEN CONTINUE; END IF;
        IF EXISTS (SELECT 1 FROM invoice_items x WHERE x.invoice_id = inv.id AND x.metadata->>'discount_kind' IN ('early','early_2027')
                    AND (x.metadata->>'discount_for_item' = li.id::text OR x.metadata->>'discount_term_id' = li.metadata->>'term_id')) THEN CONTINUE; END IF;
        INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
        VALUES (inv.id, v_ep, 'Early Payment Discount', 1, -10, 0, 0, -10,
          jsonb_build_object('discount_kind','early','discount_for_item',li.id,'discount_term_id',li.metadata->>'term_id','source','hello_prepay'),
          'public_hello_chat','public_hello_chat') RETURNING id INTO v_id;
        v_added := v_added || v_id; v_delta := v_delta + 10;
        IF v_ep2 IS NOT NULL AND extract(year FROM t.start_date) = 2027 AND v_today <= DATE '2026-12-31' THEN
          INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
          VALUES (inv.id, v_ep2, '2027 Early Payment Discount', 1, -10, 0, 0, -10,
            jsonb_build_object('discount_kind','early_2027','discount_for_item',li.id,'discount_term_id',li.metadata->>'term_id','source','hello_prepay'),
            'public_hello_chat','public_hello_chat') RETURNING id INTO v_id;
          v_added := v_added || v_id; v_delta := v_delta + 10;
        END IF;
      ELSE
        FOR d IN SELECT x.* FROM invoice_items x WHERE x.invoice_id = inv.id AND x.metadata->>'discount_kind' IN ('early','early_2027')
                  AND coalesce(x.metadata->>'manual_early','') <> 'true'
                  AND (x.metadata->>'discount_for_item' = li.id::text OR x.metadata->>'discount_term_id' = li.metadata->>'term_id') LOOP
          v_removed := v_removed || to_jsonb(d);
          v_delta := v_delta + d.total_amount;
          DELETE FROM invoice_items WHERE id = d.id;
        END LOOP;
      END IF;
    END LOOP;
    IF cardinality(v_added) = 0 AND jsonb_array_length(v_removed) = 0 THEN CONTINUE; END IF;
    INSERT INTO hello_prepay_adjustments (session_id, invoice_id, before_invoice, added_item_ids, removed_items)
    VALUES (p_session_id, inv.id, jsonb_build_object('subtotal',inv.subtotal,'discount_amount',inv.discount_amount,
      'tax_amount',inv.tax_amount,'total_amount',inv.total_amount,'status',inv.status), v_added, v_removed);
    v_e := CASE WHEN v_incl AND v_rate > 0 THEN round(v_delta / (1 + v_rate/100), 2) ELSE v_delta END;
    v_disc := greatest(round(coalesce(inv.discount_amount,0) + v_e, 2), 0);
    IF v_incl THEN
      v_tax := round((coalesce(inv.total_amount,0) - v_delta) * v_rate / (100 + v_rate), 2);
      UPDATE invoices SET discount_amount = v_disc, tax_amount = v_tax,
        total_amount = round(coalesce(total_amount,0) - v_delta, 2), updated_at = now() WHERE id = inv.id;
    ELSE
      v_tax := CASE WHEN v_rate > 0 AND coalesce(inv.tax_amount,0) > 0
                    THEN _tax_floor(greatest(round(inv.tax_amount * 100 / v_rate, 2) - v_delta, 0) * v_rate / 100)
                    ELSE coalesce(inv.tax_amount,0) END;
      UPDATE invoices SET discount_amount = v_disc, tax_amount = v_tax,
        total_amount = round(coalesce(inv.total_amount,0) - coalesce(inv.tax_amount,0) - v_delta + v_tax, 2), updated_at = now() WHERE id = inv.id;
    END IF;
    PERFORM recalc_invoice_from_payments(inv.id);
    v_changed := v_changed + 1;
  END LOOP;
  RETURN v_changed;
END $function$;