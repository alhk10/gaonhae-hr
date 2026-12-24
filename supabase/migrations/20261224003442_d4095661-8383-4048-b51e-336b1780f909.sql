DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('payroll_internal.allowance_items(text,text)'::regprocedure) INTO d;
 IF strpos(d,'FROM jsonb_array_elements(state) WHERE (item->>''amount'')::numeric>0')=0 THEN RAISE EXCEPTION 'Allowance result filter patch missing'; END IF;
 d:=replace(d,'FROM jsonb_array_elements(state) WHERE (item->>''amount'')::numeric>0','FROM jsonb_array_elements(state) item WHERE (item->>''amount'')::numeric>0');
 EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.payroll_holiday_recount_preview() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$
 SELECT data||jsonb_build_object('fingerprint',md5(data::text)) FROM (SELECT payroll_internal.holiday_recount_2026() AS data) preview
$$;
