CREATE OR REPLACE FUNCTION public.get_limited_edition_options(p_product_ids uuid[])
RETURNS TABLE(product_id uuid, name text, designs text[], sizes text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT l.product_id, l.name, l.designs, l.sizes FROM public.limited_edition_products l WHERE l.product_id = ANY(p_product_ids) $$;
GRANT EXECUTE ON FUNCTION public.get_limited_edition_options(uuid[]) TO anon, authenticated, service_role;