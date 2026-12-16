CREATE OR REPLACE FUNCTION public._impl_copy_guards_product_branch_settings(
  p_source_branch_id text,
  p_target_branch_ids text[],
  p_copy_availability boolean,
  p_copy_prices boolean,
  p_actor text DEFAULT NULL::text
)
RETURNS TABLE(branches_updated integer, items_copied integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_source_id text := NULLIF(trim(COALESCE(p_source_branch_id, '')), '');
  v_source_currency text;
  v_targets text[];
  v_missing_count integer;
  v_mismatch_branch text;
  v_mismatch_currency text;
  v_item_count integer;
BEGIN
  IF NOT COALESCE(p_copy_availability, false) AND NOT COALESCE(p_copy_prices, false) THEN
    RAISE EXCEPTION 'Choose at least one setting to copy (availability or prices)';
  END IF;

  IF v_source_id IS NULL THEN
    RAISE EXCEPTION 'Source branch is required';
  END IF;

  SELECT COALESCE(NULLIF(trim(b.currency), ''), 'SGD')
    INTO v_source_currency
    FROM public.branches b
   WHERE b.id = v_source_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source branch not found';
  END IF;

  IF p_target_branch_ids IS NULL OR array_length(p_target_branch_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one destination branch';
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT trim(x)
    FROM unnest(p_target_branch_ids) AS x
    WHERE trim(COALESCE(x, '')) <> ''
      AND trim(x) <> v_source_id
    ORDER BY 1
  ) INTO v_targets;

  IF v_targets IS NULL OR array_length(v_targets, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one destination branch other than the source branch';
  END IF;

  SELECT count(*)
    INTO v_missing_count
    FROM unnest(v_targets) AS t(id)
    LEFT JOIN public.branches b ON b.id = t.id
   WHERE b.id IS NULL;

  IF v_missing_count > 0 THEN
    RAISE EXCEPTION 'One or more destination branches were not found';
  END IF;

  IF COALESCE(p_copy_prices, false) THEN
    SELECT b.name, COALESCE(NULLIF(trim(b.currency), ''), 'SGD')
      INTO v_mismatch_branch, v_mismatch_currency
      FROM public.branches b
     WHERE b.id = ANY(v_targets)
       AND COALESCE(NULLIF(trim(b.currency), ''), 'SGD') <> v_source_currency
     ORDER BY b.name
     LIMIT 1;

    IF v_mismatch_branch IS NOT NULL THEN
      RAISE EXCEPTION 'Cannot copy prices from % to % (%). Copy availability only instead.',
        v_source_currency, v_mismatch_branch, v_mismatch_currency;
    END IF;
  END IF;

  SELECT count(*)::integer
    INTO v_item_count
    FROM public._impl_guards_products_for_branch_admin(v_source_id);

  IF v_item_count = 0 THEN
    RETURN QUERY SELECT 0::integer, 0::integer;
    RETURN;
  END IF;

  INSERT INTO public.guards_branch_products (
    branch_id,
    item_key,
    product_id,
    is_available,
    price_override,
    updated_by
  )
  SELECT
    t.branch_id,
    src.item_key,
    src.product_id,
    CASE WHEN COALESCE(p_copy_availability, false) THEN src.is_available ELSE true END,
    CASE WHEN COALESCE(p_copy_prices, false) THEN src.price_override ELSE NULL::numeric END,
    p_actor
  FROM unnest(v_targets) AS t(branch_id)
  CROSS JOIN public._impl_guards_products_for_branch_admin(v_source_id) AS src
  ON CONFLICT (branch_id, item_key) DO UPDATE
    SET is_available = CASE
          WHEN COALESCE(p_copy_availability, false) THEN EXCLUDED.is_available
          ELSE public.guards_branch_products.is_available
        END,
        price_override = CASE
          WHEN COALESCE(p_copy_prices, false) THEN EXCLUDED.price_override
          ELSE public.guards_branch_products.price_override
        END,
        product_id = EXCLUDED.product_id,
        updated_by = EXCLUDED.updated_by,
        updated_at = now();

  RETURN QUERY SELECT array_length(v_targets, 1)::integer, v_item_count;
END;
$function$;

REVOKE ALL ON FUNCTION public._impl_copy_guards_product_branch_settings(text, text[], boolean, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._impl_copy_guards_product_branch_settings(text, text[], boolean, boolean, text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_copy_guards_product_branch_settings(
  p_source_branch_id text,
  p_target_branch_ids text[],
  p_copy_availability boolean,
  p_copy_prices boolean,
  p_actor text DEFAULT NULL::text,
  p_password text DEFAULT NULL::text
)
RETURNS TABLE(branches_updated integer, items_copied integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_bid text;
BEGIN
  PERFORM public._settings_guard(p_password, p_source_branch_id);

  IF p_target_branch_ids IS NULL OR array_length(p_target_branch_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one destination branch';
  END IF;

  FOR v_bid IN
    SELECT DISTINCT trim(x)
    FROM unnest(p_target_branch_ids) AS x
    WHERE trim(COALESCE(x, '')) <> ''
  LOOP
    PERFORM public._settings_guard(p_password, v_bid);
  END LOOP;

  RETURN QUERY
  SELECT *
  FROM public._impl_copy_guards_product_branch_settings(
    p_source_branch_id,
    p_target_branch_ids,
    p_copy_availability,
    p_copy_prices,
    p_actor
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.admin_copy_guards_product_branch_settings(text, text[], boolean, boolean, text, text) TO anon, authenticated, service_role;