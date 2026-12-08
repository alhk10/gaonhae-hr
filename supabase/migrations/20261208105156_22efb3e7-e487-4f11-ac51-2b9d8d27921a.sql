CREATE OR REPLACE FUNCTION public.access_product_term_prices_bulk_set(p_password text, p_from_year int, p_from_term int, p_rows jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb; n int := 0; v_branch text; v_price numeric;
BEGIN
  PERFORM public._settings_guard(p_password, NULL, true);
  IF p_from_term NOT BETWEEN 1 AND 4 OR p_from_year < 2024 THEN RAISE EXCEPTION 'Pick a valid term'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(COALESCE(p_rows,'[]'::jsonb)) LOOP
    v_branch := NULLIF(r->>'branch_id','');
    v_price := (r->>'price')::numeric;
    IF v_price IS NULL OR v_price < 0 THEN RAISE EXCEPTION 'Price must be 0 or more'; END IF;
    DELETE FROM public.product_term_prices WHERE product_id = (r->>'product_id')::uuid
      AND COALESCE(branch_id,'') = COALESCE(v_branch,'') AND from_year = p_from_year AND from_term = p_from_term;
    INSERT INTO public.product_term_prices (product_id, branch_id, from_year, from_term, price, created_by)
    VALUES ((r->>'product_id')::uuid, v_branch, p_from_year, p_from_term, round(v_price,2), auth.uid());
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.access_product_term_prices_bulk_set(text,int,int,jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.access_product_term_prices_bulk_set(text,int,int,jsonb) TO anon, authenticated;