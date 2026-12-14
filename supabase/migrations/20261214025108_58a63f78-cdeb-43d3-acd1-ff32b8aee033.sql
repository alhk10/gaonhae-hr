CREATE OR REPLACE FUNCTION public.list_external_invoice_products_with_tax(p_password text, p_branch_id text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('metadata',p->'metadata') ORDER BY c.category,c.name),'[]'::jsonb)
  FROM public.list_external_invoice_products(p_password,p_branch_id) c
  LEFT JOIN jsonb_array_elements(public.get_access_invoice_catalog(p_branch_id)->'products') p ON p->>'id'=c.id::text;
$$;
COMMENT ON FUNCTION public.list_external_invoice_products_with_tax(text,text) IS 'Invoker wrapper; uses the existing catalogue and password/branch-checked product list, with no new elevated table permissions.';