CREATE TABLE public.hello_prepay_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  before_invoice jsonb NOT NULL,
  added_item_ids uuid[] NOT NULL DEFAULT '{}',
  removed_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.hello_prepay_adjustments TO service_role;
ALTER TABLE public.hello_prepay_adjustments ENABLE ROW LEVEL SECURITY;
CREATE INDEX ON public.hello_prepay_adjustments (invoice_id);

CREATE OR REPLACE FUNCTION public._prepay_revert(p_adj uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE a record; r jsonb;
BEGIN
  SELECT * INTO a FROM hello_prepay_adjustments WHERE id = p_adj FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  DELETE FROM invoice_items WHERE id = ANY (a.added_item_ids);
  FOR r IN SELECT * FROM jsonb_array_elements(a.removed_items) LOOP
    INSERT INTO invoice_items SELECT * FROM jsonb_populate_record(NULL::invoice_items, r) ON CONFLICT (id) DO NOTHING;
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
END $$;

-- Keep adjustments that were followed by a payment; restore stale unpaid ones.
CREATE OR REPLACE FUNCTION public._prepay_cleanup(p_invoice_ids uuid[] DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE a record;
BEGIN
  DELETE FROM hello_prepay_adjustments h
   WHERE (p_invoice_ids IS NULL OR h.invoice_id = ANY (p_invoice_ids))
     AND EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = h.invoice_id AND p.created_at >= h.created_at);
  FOR a IN SELECT id FROM hello_prepay_adjustments
            WHERE created_at < now() - interval '30 minutes'
              AND (p_invoice_ids IS NULL OR invoice_id = ANY (p_invoice_ids)) LOOP
    PERFORM _prepay_revert(a.id);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.hello_apply_prepay_discount(p_session_id uuid, p_student_id uuid, p_invoice_ids uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Singapore')::date;
  inv record; li record; t record; d record;
  v_ep uuid; v_ep2 uuid; v_added uuid[]; v_removed jsonb; v_delta numeric; v_rate numeric; v_incl boolean;
  v_id uuid; v_disc numeric; v_tax numeric; v_changed integer := 0; v_e numeric;
BEGIN
  IF NOT _validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
  PERFORM _prepay_cleanup(p_invoice_ids);
  -- Undo any earlier unfinished change from this session first.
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
                AND lower(coalesce(c.name, p.category, '')) = 'classes'
                AND nullif(ii.metadata->>'term_id','') IS NOT NULL LOOP
      SELECT start_date, total_weeks INTO t FROM term_calendars WHERE id = (li.metadata->>'term_id')::uuid;
      IF t.start_date IS NULL THEN CONTINUE; END IF;
      v_rate := greatest(v_rate, coalesce(li.tax_rate,0));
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
                  AND (x.metadata->>'discount_for_item' = li.id::text OR x.metadata->>'discount_term_id' = li.metadata->>'term_id') LOOP
          v_removed := v_removed || to_jsonb(d);
          v_delta := v_delta + d.total_amount; -- negative
          DELETE FROM invoice_items WHERE id = d.id;
        END LOOP;
      END IF;
    END LOOP;
    IF cardinality(v_added) = 0 AND jsonb_array_length(v_removed) = 0 THEN CONTINUE; END IF;
    INSERT INTO hello_prepay_adjustments (session_id, invoice_id, before_invoice, added_item_ids, removed_items)
    VALUES (p_session_id, inv.id, jsonb_build_object('subtotal',inv.subtotal,'discount_amount',inv.discount_amount,
      'tax_amount',inv.tax_amount,'total_amount',inv.total_amount,'status',inv.status), v_added, v_removed);
    -- v_delta: positive = discount added (gross), negative = discount removed.
    v_e := CASE WHEN v_incl AND v_rate > 0 THEN round(v_delta / (1 + v_rate/100), 2) ELSE v_delta END;
    v_disc := greatest(round(coalesce(inv.discount_amount,0) + v_e, 2), 0);
    IF v_incl THEN
      v_tax := round((coalesce(inv.total_amount,0) - v_delta) * v_rate / (100 + v_rate), 2);
      UPDATE invoices SET discount_amount = v_disc, tax_amount = v_tax,
        total_amount = round(coalesce(total_amount,0) - v_delta, 2), updated_at = now() WHERE id = inv.id;
    ELSE
      v_tax := CASE WHEN v_rate > 0 THEN _tax_floor((coalesce(inv.subtotal,0) - v_disc) * v_rate / 100) ELSE coalesce(inv.tax_amount,0) END;
      UPDATE invoices SET discount_amount = v_disc, tax_amount = v_tax,
        total_amount = round(coalesce(subtotal,0) - v_disc + v_tax, 2), updated_at = now() WHERE id = inv.id;
    END IF;
    PERFORM recalc_invoice_from_payments(inv.id);
    v_changed := v_changed + 1;
  END LOOP;
  RETURN v_changed;
END $$;

CREATE OR REPLACE FUNCTION public.hello_revert_prepay_discount(p_session_id uuid, p_student_id uuid, p_invoice_ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT _validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
  PERFORM _prepay_cleanup(p_invoice_ids);
  PERFORM _prepay_revert(h.id) FROM hello_prepay_adjustments h
   JOIN invoices i ON i.id = h.invoice_id AND i.student_id = p_student_id
   WHERE h.session_id = p_session_id AND h.invoice_id = ANY (p_invoice_ids)
     AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = h.invoice_id AND p.created_at >= h.created_at);
END $$;

REVOKE EXECUTE ON FUNCTION public._prepay_revert(uuid) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._prepay_cleanup(uuid[]) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hello_apply_prepay_discount(uuid, uuid, uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hello_revert_prepay_discount(uuid, uuid, uuid[]) TO anon, authenticated;