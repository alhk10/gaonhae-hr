CREATE OR REPLACE FUNCTION payroll_internal.allowance_items(p_employee text,p_period text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE state jsonb:='{}'::jsonb; m text; ov jsonb; r record; x jsonb; key text;
BEGIN
 IF p_period IS NULL OR p_period !~ '^(19|20)[0-9]{2}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Choose a valid payroll month'; END IF;
 FOR r IN SELECT id,name,amount,effective_month FROM employee_allowance_changes WHERE employee_id=p_employee AND baseline AND effective_month<=p_period ORDER BY effective_month,change_order LOOP
  key:=lower(btrim(r.name)); state:=state||jsonb_build_object(key,jsonb_build_object('name',btrim(r.name),'amount',r.amount,'scope','recurring','id',r.id,'origin_month',r.effective_month,'baseline',true));
 END LOOP;
 FOR m IN
  SELECT effective_month FROM employee_allowance_changes WHERE employee_id=p_employee AND NOT baseline AND effective_month<=p_period
  UNION SELECT month FROM payroll_monthly_overrides WHERE employee_id=p_employee AND allowances IS NOT NULL AND month<=p_period
  ORDER BY 1
 LOOP
  SELECT allowances INTO ov FROM payroll_monthly_overrides WHERE employee_id=p_employee AND month=m;
  IF ov IS NOT NULL THEN
   state:='{}'::jsonb;
   FOR x IN SELECT value FROM jsonb_array_elements(ov) LOOP
    key:=lower(btrim(x->>'name')); state:=state||jsonb_build_object(key,jsonb_build_object('name',btrim(x->>'name'),'amount',(x->>'amount')::numeric,'scope',coalesce(x->>'scope','month'),'id',x->>'id','origin_month',m,'baseline',false));
   END LOOP;
  END IF;
  FOR r IN SELECT id,name,amount,scope FROM employee_allowance_changes WHERE employee_id=p_employee AND effective_month=m AND NOT baseline ORDER BY change_order LOOP
   key:=lower(btrim(r.name)); state:=state||jsonb_build_object(key,jsonb_build_object('name',btrim(r.name),'amount',r.amount,'scope',r.scope,'id',r.id,'origin_month',m,'baseline',false));
  END LOOP;
 END LOOP;
 RETURN coalesce((SELECT jsonb_agg(value ORDER BY value->>'name') FROM jsonb_each(state) WHERE (value->>'amount')::numeric>0),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION payroll_internal.allowance_items(text,text) FROM PUBLIC,anon,authenticated;
