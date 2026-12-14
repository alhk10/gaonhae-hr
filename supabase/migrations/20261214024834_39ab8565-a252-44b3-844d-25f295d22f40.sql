DO $patch$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef('public.create_access_invoice(jsonb)'::regprocedure) INTO d;
  d := replace(d, '  v_tax_included boolean;', '  v_tax_included boolean; v_line_included boolean; v_line_tax numeric;');
  d := replace(d, '    IF v_tax_included THEN', $s$    v_line_included := v_tax_included OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = NULLIF(v_item->>'product_id','')::uuid AND lower(v_country) = 'singapore' AND p.metadata ? 'membership_tier' AND p.metadata->>'membership_year' = '2027');
    v_line_tax := public._tax_floor(CASE WHEN v_line_included THEN v_price - v_price / (1 + v_tax_rate) ELSE v_price * v_tax_rate END);
    IF v_line_included THEN$s$);
  d := replace(d, 'v_subtotal := v_subtotal + v_price / (1 + v_tax_rate);', 'v_subtotal := v_subtotal + v_price - v_line_tax;');
  d := replace(d, 'v_tax := v_tax + v_price - v_price / (1 + v_tax_rate);', 'v_tax := v_tax + v_line_tax;');
  d := replace(d, 'v_tax := v_tax + v_price * v_tax_rate;', 'v_tax := v_tax + v_line_tax;');
  d := replace(d, '    INSERT INTO public.invoice_items (', $s$    v_line_included := v_tax_included OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = NULLIF(v_item->>'product_id','')::uuid AND lower(v_country) = 'singapore' AND p.metadata ? 'membership_tier' AND p.metadata->>'membership_year' = '2027');
    v_line_tax := public._tax_floor(CASE WHEN v_line_included THEN v_price - v_price / (1 + v_tax_rate) ELSE v_price * v_tax_rate END);
    INSERT INTO public.invoice_items ($s$);
  d := replace(d, 'CASE WHEN v_tax_included THEN v_price - v_price/(1+v_tax_rate) ELSE v_price * v_tax_rate END', 'v_line_tax');
  d := replace(d, 'CASE WHEN v_tax_included THEN v_price ELSE v_price * (1+v_tax_rate) END', 'CASE WHEN v_line_included THEN v_price ELSE v_price + v_line_tax END');
  d := replace(d, $s$      v_item->'metadata',
      'access_portal'$s$, $s$      CASE WHEN v_line_included AND NOT v_tax_included THEN coalesce(v_item->'metadata','{}'::jsonb) || jsonb_build_object('tax_inclusive',true,'gst_included',true) ELSE v_item->'metadata' END,
      'access_portal'$s$);
  IF position('v_line_included := v_tax_included OR EXISTS' IN d) = 0 OR position('CASE WHEN v_tax_included THEN v_price' IN d) > 0 THEN RAISE EXCEPTION 'Access membership patch did not apply'; END IF;
  EXECUTE d;

  SELECT pg_get_functiondef('public.create_external_invoice(text,jsonb)'::regprocedure) INTO d;
  d := replace(d, 'v_country text; v_rate numeric; v_incl boolean;', 'v_country text; v_rate numeric; v_incl boolean; v_line_incl boolean; v_incl_tax numeric := 0;');
  d := replace(d, '    IF v_incl THEN v_tax_line :=', $s$    v_line_incl := v_incl OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = v_pid AND lower(v_country) = 'singapore' AND p.metadata ? 'membership_tier' AND p.metadata->>'membership_year' = '2027');
    IF v_line_incl THEN v_tax_line :=$s$);
  d := replace(d, '    v_tax := v_tax + v_tax_line;', '    v_tax := v_tax + v_tax_line; IF v_line_incl THEN v_incl_tax := v_incl_tax + v_tax_line; END IF;');
  d := replace(d, 'total_amount, created_by)', 'total_amount, metadata, created_by)');
  d := replace(d, 'round(CASE WHEN v_incl THEN v_line ELSE v_line + v_tax_line END,2), v_by)', $s$round(CASE WHEN v_line_incl THEN v_line ELSE v_line + v_tax_line END,2), CASE WHEN v_line_incl AND NOT v_incl THEN jsonb_build_object('tax_inclusive',true,'gst_included',true) ELSE NULL END, v_by)$s$);
  d := replace(d, 'round(v_gross_sum - v_disc_sum, 2) + v_tax END', 'round(v_gross_sum - v_disc_sum, 2) + public._tax_floor(v_tax - v_incl_tax) END');
  -- Extract added GST before rounding the total-GST figure, so inclusive membership tax cannot add a cent to the bill.
  d := replace(d, '  v_tax := _tax_floor(v_tax);', '  v_total := CASE WHEN v_incl THEN round(v_gross_sum - v_disc_sum,2) ELSE round(v_gross_sum - v_disc_sum,2) + public._tax_floor(v_tax - v_incl_tax) END;\n  v_tax := _tax_floor(v_tax);');
  -- Remove the old total assignment (it would use the rounded all-GST figure).
  d := replace(d, '  v_total := CASE WHEN v_incl THEN round(v_gross_sum - v_disc_sum, 2) ELSE round(v_gross_sum - v_disc_sum, 2) + public._tax_floor(v_tax - v_incl_tax) END;', '');
  d := replace(d, E'END;\\n  v_tax', E'END;\n  v_tax');
  IF position('v_line_incl := v_incl OR EXISTS' IN d) = 0 OR position('round(CASE WHEN v_incl THEN v_line' IN d) > 0 THEN RAISE EXCEPTION 'External membership patch did not apply'; END IF;
  EXECUTE d;
END $patch$;