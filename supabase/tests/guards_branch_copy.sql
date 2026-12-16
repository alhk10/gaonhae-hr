-- Regression checks; run as the database test owner. All fixtures roll back.
BEGIN;
DO $$
DECLARE
  a text;
  b text;
  result record;
  available boolean;
  price numeric;
  actor text;
  limited_pw text := '__guards_copy_test_limited__';
  all_pw text := '__guards_copy_test_all__';
BEGIN
  SELECT item_key INTO a FROM public._impl_guards_products_for_branch_admin('balmoral')
    WHERE item_type = 'product' ORDER BY item_key LIMIT 1;
  SELECT item_key INTO b FROM public._impl_guards_products_for_branch_admin('balmoral')
    WHERE item_type = 'product' AND item_key <> a ORDER BY item_key LIMIT 1;
  IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'Two catalogue products required'; END IF;
  INSERT INTO public.access_unlock_passwords (label, branch_id, password_hash, view_only) VALUES
    ('copy-test', 'balmoral,yishun', encode(extensions.digest(limited_pw, 'sha256'), 'hex'), false),
    ('copy-test', '*', encode(extensions.digest(all_pw, 'sha256'), 'hex'), false);
  PERFORM public._impl_set_guards_product_branch_setting('balmoral', 'gaonhae_set', NULL, false, 155.50, 'fixture');
  PERFORM public._impl_set_guards_product_branch_setting('balmoral', a, a::uuid, true, NULL, 'fixture');
  PERFORM public._impl_set_guards_product_branch_setting('balmoral', b, b::uuid, false, 42, 'fixture');
  PERFORM public._impl_set_guards_product_branch_setting('yishun', 'gaonhae_set', NULL, true, 199, 'fixture');
  PERFORM public._impl_set_guards_product_branch_setting('yishun', a, a::uuid, false, 88, 'fixture');
  DELETE FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = b;
  PERFORM public._impl_set_guards_product_branch_setting('yishun', '__destination_only__', NULL, false, 77.77, 'fixture');

  SELECT * INTO result FROM public.admin_copy_guards_product_branch_settings(
    'balmoral', ARRAY['yishun','yishun','balmoral'], true, false, 'availability-test', limited_pw);
  IF result.branches_updated <> 1 THEN RAISE EXCEPTION 'Destination deduplication failed'; END IF;
  SELECT is_available, price_override, updated_by INTO available, price, actor
    FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = 'gaonhae_set';
  IF available IS DISTINCT FROM false OR price IS DISTINCT FROM 199 OR actor <> 'availability-test' THEN
    RAISE EXCEPTION 'Availability-only must preserve prices and record actor'; END IF;
  SELECT is_available, price_override INTO available, price
    FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = b;
  IF available IS DISTINCT FROM false OR price IS NOT NULL THEN RAISE EXCEPTION 'New availability row must keep blank price'; END IF;
  SELECT is_available, price_override INTO available, price
    FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = '__destination_only__';
  IF available IS DISTINCT FROM false OR price IS DISTINCT FROM 77.77 THEN RAISE EXCEPTION 'Destination-only row changed'; END IF;

  PERFORM public._impl_set_guards_product_branch_setting('yishun', a, a::uuid, false, 88, 'fixture');
  DELETE FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = b;
  PERFORM * FROM public.admin_copy_guards_product_branch_settings('balmoral', ARRAY['yishun'], false, true, 'prices-test', limited_pw);
  SELECT is_available, price_override INTO available, price FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = a;
  IF available IS DISTINCT FROM false OR price IS NOT NULL THEN RAISE EXCEPTION 'Prices-only must clear blank override and preserve availability'; END IF;
  SELECT is_available, price_override INTO available, price FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = b;
  IF available IS DISTINCT FROM true OR price IS DISTINCT FROM 42 THEN RAISE EXCEPTION 'New price row must preserve effective availability'; END IF;

  PERFORM * FROM public.admin_copy_guards_product_branch_settings('balmoral', ARRAY['yishun'], true, true, 'both-test', limited_pw);
  SELECT is_available, price_override INTO available, price FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = b;
  IF available IS DISTINCT FROM false OR price IS DISTINCT FROM 42 THEN RAISE EXCEPTION 'Both fields not copied'; END IF;

  BEGIN
    PERFORM * FROM public.admin_copy_guards_product_branch_settings('balmoral', ARRAY['floreat'], false, true, NULL, all_pw);
    RAISE EXCEPTION 'Expected currency refusal';
  EXCEPTION WHEN OTHERS THEN IF position('Cannot copy prices' IN SQLERRM) = 0 THEN RAISE; END IF; END;
  SELECT * INTO result FROM public.admin_copy_guards_product_branch_settings('balmoral', ARRAY['floreat'], true, false, NULL, all_pw);
  IF result.branches_updated <> 1 THEN RAISE EXCEPTION 'Cross-currency availability failed'; END IF;
  BEGIN
    PERFORM * FROM public.admin_copy_guards_product_branch_settings('balmoral', ARRAY['yishun','kembangan'], true, false, NULL, limited_pw);
    RAISE EXCEPTION 'Expected scope refusal';
  EXCEPTION WHEN OTHERS THEN IF position('another branch' IN SQLERRM) = 0 THEN RAISE; END IF; END;
  BEGIN
    PERFORM * FROM public.admin_copy_guards_product_branch_settings('balmoral', ARRAY['yishun'], true, false, NULL, NULL);
    RAISE EXCEPTION 'Expected password refusal';
  EXCEPTION WHEN OTHERS THEN IF position('password' IN lower(SQLERRM)) = 0 THEN RAISE; END IF; END;
  BEGIN
    PERFORM * FROM public.admin_copy_guards_product_branch_settings('balmoral', ARRAY['yishun'], false, false, NULL, all_pw);
    RAISE EXCEPTION 'Expected no-fields refusal';
  EXCEPTION WHEN OTHERS THEN IF position('at least one setting' IN SQLERRM) = 0 THEN RAISE; END IF; END;
  PERFORM public._impl_set_guards_product_branch_setting('yishun', 'gaonhae_set', NULL, true, 123.45, 'before-failure');
  BEGIN
    PERFORM * FROM public.admin_copy_guards_product_branch_settings('balmoral', ARRAY['yishun','__missing_branch__'], true, true, NULL, all_pw);
    RAISE EXCEPTION 'Expected missing destination refusal';
  EXCEPTION WHEN OTHERS THEN IF position('not found' IN SQLERRM) = 0 THEN RAISE; END IF; END;
  SELECT is_available, price_override INTO available, price FROM public.guards_branch_products WHERE branch_id = 'yishun' AND item_key = 'gaonhae_set';
  IF available IS DISTINCT FROM true OR price IS DISTINCT FROM 123.45 THEN RAISE EXCEPTION 'Failed copy changed valid destination'; END IF;
END $$;
ROLLBACK;