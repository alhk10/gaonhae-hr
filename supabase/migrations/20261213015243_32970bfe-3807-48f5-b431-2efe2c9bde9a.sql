CREATE OR REPLACE FUNCTION public._prepay_2027_locked(p_on date)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $function$
 SELECT (now() AT TIME ZONE 'Asia/Singapore')::date <= DATE '2026-12-31'
$function$;
CREATE OR REPLACE FUNCTION public._gst_inclusive(p_country text, p_on date)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $function$
 SELECT CASE lower(coalesce(p_country,''))
 WHEN 'australia' THEN true
 WHEN 'singapore' THEN coalesce(p_on, (now() AT TIME ZONE 'Asia/Singapore')::date) >= DATE '2027-01-02' AND NOT public._prepay_2027_locked(p_on)
 ELSE false END
$function$;
CREATE OR REPLACE FUNCTION public.get_term_unit_prices(p_branch_id text)
RETURNS TABLE(product_id uuid, term_id uuid, unit_price numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $function$
 SELECT x.product_id, t.id, public._product_term_price(x.product_id, p_branch_id, t.id)
 FROM public.term_calendars t
 CROSS JOIN (SELECT DISTINCT product_id FROM public.product_term_prices WHERE branch_id = p_branch_id OR branch_id IS NULL) x
 WHERE t.branch_id = p_branch_id
 AND public._product_term_price(x.product_id, p_branch_id, t.id) IS NOT NULL
$function$;
GRANT EXECUTE ON FUNCTION public.get_term_unit_prices(text) TO anon, authenticated;
DO $patch$
DECLARE old_def text; new_def text; needle text;
BEGIN
 SELECT pg_get_functiondef('public.submit_public_chat_invoice(uuid,uuid,text,text,jsonb,numeric,text,text,text)'::regprocedure) INTO old_def;
 needle := '    v_line_incl := v_tax_inclusive;';
 IF position(needle in old_def) = 0 THEN RAISE EXCEPTION 'Missing weekly-price insertion point'; END IF;
 new_def := replace(old_def, needle, $insert$
    -- Normal weekly class plans are authoritative on the server. Preserve the
    -- one-week/ad-hoc exception, packages, and the membership price override.
    IF v_term_id IS NOT NULL AND v_qty > 1
       AND coalesce(v_plan, 'term') IN ('term', 'four_weeks')
       AND NULLIF(v_item->>'package_key', '') IS NULL
       AND NOT (v_product.metadata ? 'membership_tier')
       AND EXISTS (SELECT 1 FROM public.products p JOIN public.product_categories c ON c.id = p.category_id
                   WHERE p.id = v_product.id AND c.name = 'Classes' AND NOT coalesce(p.is_adhoc_lesson, false)) THEN
      IF NOT EXISTS (SELECT 1 FROM public.term_calendars t WHERE t.id = v_term_id AND t.branch_id = p_branch_id) THEN
        RAISE EXCEPTION 'Term is not available for this branch';
      END IF;
      SELECT coalesce(public._product_term_price(p.id, p_branch_id, v_term_id),
        (SELECT pr.price_override FROM public.price_rules pr WHERE pr.product_id = p.id
         AND pr.branch_id = p_branch_id AND pr.is_active = true LIMIT 1), p.base_price)
      INTO v_customer_unit FROM public.products p WHERE p.id = v_product.id;
    END IF;
    v_line_incl := v_tax_inclusive;$insert$);
 needle := 'GREATEST(CURRENT_DATE, COALESCE((SELECT max(tc.start_date) FROM public.term_calendars tc WHERE tc.id::text IN (SELECT NULLIF(e->>''term_id'','''') FROM jsonb_array_elements(p_items) e)), CURRENT_DATE))';
 IF position(needle in new_def) = 0 THEN RAISE EXCEPTION 'Missing hello GST date expression'; END IF;
 new_def := replace(new_def, needle, 'GREATEST((now() AT TIME ZONE ''Asia/Singapore'')::date, COALESCE((SELECT max(tc.start_date) FROM public.term_calendars tc WHERE tc.id::text IN (SELECT NULLIF(e->>''term_id'','''') FROM jsonb_array_elements(p_items) e)), (now() AT TIME ZONE ''Asia/Singapore'')::date))');
 EXECUTE new_def;
 SELECT pg_get_functiondef('public.create_external_invoice(text,jsonb)'::regprocedure) INTO old_def;
 needle := 'public._gst_inclusive(v_country, CURRENT_DATE)';
 IF position(needle in old_def) = 0 THEN RAISE EXCEPTION 'Missing external GST date expression'; END IF;
 EXECUTE replace(old_def, needle, 'public._gst_inclusive(v_country, (now() AT TIME ZONE ''Asia/Singapore'')::date)');
END $patch$;