ALTER FUNCTION public._product_term_price(uuid, text, uuid) SECURITY INVOKER;
ALTER FUNCTION public.get_term_unit_prices(text) SECURITY INVOKER;
REVOKE EXECUTE ON FUNCTION public._product_term_price(uuid, text, uuid) FROM PUBLIC, anon;