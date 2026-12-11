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
  v_staff jsonb; v_line jsonb; v_gross numeric; v_linked numeric; v_line_tax numeric;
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
    v_added := '{}'; v_removed := '[]'::jsonb; v_delta := 0; v_rate := 0; v_incl := false; v_staff := '[]'::jsonb;
    FOR li IN SELECT ii.* FROM invoice_items ii JOIN products p ON p.id = ii.product_id
               LEFT JOIN product_categories c ON c.id = p.category_id
              WHERE ii.invoice_id = inv.id AND NOT (coalesce(ii.metadata,'{}'::jsonb) ? 'discount_kind')
                AND lower(coalesce(c.name, '')) = 'classes'
                AND nullif(ii.metadata->>'term_id','') IS NOT NULL LOOP
      SELECT start_date, total_weeks INTO t FROM term_calendars WHERE id = (li.metadata->>'term_id')::uuid;
      IF t.start_date IS NULL THEN CONTINUE; END IF;
      v_rate := greatest(v_rate, CASE WHEN coalesce(li.tax_rate,0) < 1 THEN coalesce(li.tax_rate,0) * 100 ELSE li.tax_rate END);
      v_incl := v_incl OR (coalesce(li.tax_amount,0) > 0 AND abs(li.total_amount - round(li.quantity*li.unit_price,2)) < 0.02);
      -- Staff-created exclusive lines store total = full class price + GST. Snapshot them
      -- so the discount tax adjustment can be undone exactly if the family does not pay.
      IF coalesce(li.tax_amount,0) > 0
         AND abs(li.total_amount - round(li.quantity*li.unit_price + li.tax_amount,2)) < 0.02 THEN
        v_staff := v_staff || jsonb_build_array(jsonb_build_object(
          'id',li.id,'tax_amount',li.tax_amount,'total_amount',li.total_amount));
      END IF;
      IF v_today <= t.start_date THEN
        IF coalesce(li.metadata->>'plan','') = 'four_weeks' OR coalesce(t.total_weeks,0) NOT IN (10,12) OR li.quantity < t.total_weeks THEN CONTINUE; END IF;
        IF EXISTS (SELECT 1 FROM invoice_items x WHERE x.invoice_id = inv.id AND x.metadata->>'discount_kind' IN ('early','early_2027')
                    AND (x.metadata->>'discount_for_item' = li.id::text OR x.metadata->>'discount_term_id' = li.metadata->>'term_id')) THEN CONTINUE; END IF;
        INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
        VALUES (inv.id, v_ep, 'Early Payment Discount', 1, -_early_base(inv.branch_id::text), 0, 0, -_early_base(inv.branch_id::text),
          jsonb_build_object('discount_kind','early','discount_for_item',li.id,'discount_term_id',li.metadata->>'term_id','source','hello_prepay'),
          'public_hello_chat','public_hello_chat') RETURNING id INTO v_id;
        v_added := v_added || v_id; v_delta := v_delta + _early_base(inv.branch_id::text);
        IF v_ep2 IS NOT NULL AND _is_2027_t1(t.start_date) AND v_today <= DATE '2026-12-31' THEN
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
      'tax_amount',inv.tax_amount,'total_amount',inv.total_amount,'status',inv.status,'staff_lines',v_staff), v_added, v_removed);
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
    -- Keep the staff-created class line's tax and displayed line total on the same
    -- after-discount basis as the invoice header. /hello-exclusive lines are unchanged.
    FOR v_line IN SELECT value FROM jsonb_array_elements(v_staff) LOOP
      SELECT * INTO li FROM invoice_items WHERE id = (v_line.value->>'id')::uuid;
      IF NOT FOUND THEN CONTINUE; END IF;
      v_gross := round(coalesce(li.quantity,1) * coalesce(li.unit_price,0), 2);
      SELECT coalesce(sum(d.total_amount),0) INTO v_linked FROM invoice_items d
       WHERE d.invoice_id = inv.id AND d.metadata->>'discount_for_item' = li.id::text;
      v_line_tax := CASE WHEN coalesce(li.tax_rate,0) > 0
        THEN _tax_floor(greatest(v_gross + coalesce(v_linked,0),0) * (CASE WHEN li.tax_rate < 1 THEN li.tax_rate ELSE li.tax_rate/100 END))
        ELSE 0 END;
      UPDATE invoice_items SET tax_amount = v_line_tax, total_amount = round(v_gross + v_line_tax,2), updated_at = now()
       WHERE id = li.id;
    END LOOP;
    PERFORM recalc_invoice_from_payments(inv.id);
    v_changed := v_changed + 1;
  END LOOP;
  RETURN v_changed;
END $function$;

CREATE OR REPLACE FUNCTION public._prepay_revert(p_adj uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a record; r jsonb;
BEGIN
  SELECT * INTO a FROM hello_prepay_adjustments WHERE id = p_adj FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  DELETE FROM invoice_items WHERE id = ANY (a.added_item_ids);
  FOR r IN SELECT * FROM jsonb_array_elements(a.removed_items) LOOP
    INSERT INTO invoice_items SELECT * FROM jsonb_populate_record(NULL::invoice_items, r) ON CONFLICT (id) DO NOTHING;
  END LOOP;
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(a.before_invoice->'staff_lines','[]'::jsonb)) LOOP
    UPDATE invoice_items SET tax_amount = (r.value->>'tax_amount')::numeric,
      total_amount = (r.value->>'total_amount')::numeric, updated_at = now()
     WHERE id = (r.value->>'id')::uuid;
  END LOOP;
  UPDATE invoices SET subtotal = (a.before_invoice->>'subtotal')::numeric,
    discount_amount = (a.before_invoice->>'discount_amount')::numeric,
    tax_amount = (a.before_invoice->>'tax_amount')::numeric,
    total_amount = (a.before_invoice->>'total_amount')::numeric,
    updated_at = now()
  WHERE id = a.invoice_id;
  PERFORM recalc_invoice_from_payments(a.invoice_id);
  UPDATE invoices SET status = a.before_invoice->>'status' WHERE id = a.invoice_id
    AND NOT EXISTS (SELECT 1 FROM payments WHERE invoice_id = a.invoice_id AND coalesce(verification_status,'pending') <> 'rejected');
  DELETE FROM hello_prepay_adjustments WHERE id = p_adj;
END $function$;