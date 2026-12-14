CREATE OR REPLACE FUNCTION public.list_external_invoice_products_with_tax(p_password text, p_branch_id text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('metadata',p.metadata) ORDER BY c.category,c.name),'[]'::jsonb)
  FROM public.list_external_invoice_products(p_password,p_branch_id) c JOIN public.products p ON p.id=c.id;
$$;
REVOKE ALL ON FUNCTION public.list_external_invoice_products_with_tax(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_external_invoice_products_with_tax(text,text) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.list_external_invoice_products_with_tax(text,text) IS 'Staff password/branch check is enforced by list_external_invoice_products before returning catalogue-only tax metadata.';