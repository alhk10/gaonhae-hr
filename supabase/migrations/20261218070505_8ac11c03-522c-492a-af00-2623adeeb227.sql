CREATE SCHEMA IF NOT EXISTS report_private;
REVOKE ALL ON SCHEMA report_private FROM PUBLIC;
GRANT USAGE ON SCHEMA report_private TO anon,authenticated;
ALTER FUNCTION public.access_sales_report(text,date,date,text,text,text,text,integer,integer) SET SCHEMA report_private;
REVOKE ALL ON FUNCTION report_private.access_sales_report(text,date,date,text,text,text,text,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION report_private.access_sales_report(text,date,date,text,text,text,text,integer,integer) TO anon,authenticated;
CREATE FUNCTION public.access_sales_report(p_password text,p_from date,p_to date,p_branch text DEFAULT NULL,p_search text DEFAULT '',p_group text DEFAULT NULL,p_item text DEFAULT NULL,p_page integer DEFAULT 0,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT report_private.access_sales_report(p_password,p_from,p_to,p_branch,p_search,p_group,p_item,p_page,p_limit);
$$;
REVOKE ALL ON FUNCTION public.access_sales_report(text,date,date,text,text,text,text,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_sales_report(text,date,date,text,text,text,text,integer,integer) TO anon,authenticated;
COMMENT ON SCHEMA report_private IS 'Non-exposed report implementation. Its single callable reader verifies the all-branch staff password before all reads.';