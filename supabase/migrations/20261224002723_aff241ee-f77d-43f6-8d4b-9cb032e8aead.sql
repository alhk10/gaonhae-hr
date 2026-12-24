CREATE OR REPLACE FUNCTION payroll_internal.working_week_details(p_employee text,p_period text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE w integer[]; m text; standard integer[];
BEGIN
 IF p_period IS NULL OR p_period !~ '^(19|20)[0-9]{2}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Choose a valid payroll month'; END IF;
 SELECT payroll_working_days INTO standard FROM employees WHERE id=p_employee;
 SELECT o.working_days,o.month INTO w,m FROM payroll_monthly_overrides o WHERE o.employee_id=p_employee AND o.month<=p_period AND o.working_days IS NOT NULL AND cardinality(o.working_days)>0 ORDER BY o.month DESC LIMIT 1;
 IF w IS NOT NULL THEN RETURN jsonb_build_object('days',w,'source','dated','source_month',m); END IF;
 RETURN jsonb_build_object('days',coalesce(standard,'{}'::integer[]),'source','standard','source_month',NULL);
END $$;

CREATE OR REPLACE FUNCTION payroll_internal.working_week(p_employee text,p_period text)
RETURNS integer[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT ARRAY(SELECT jsonb_array_elements_text(payroll_internal.working_week_details(p_employee,p_period)->'days')::integer)
$$;
REVOKE ALL ON FUNCTION payroll_internal.working_week_details(text,text),payroll_internal.working_week(text,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION payroll_internal.leave_working_dates(p_employee text,p_start date,p_end date,p_week integer[] DEFAULT NULL)
RETURNS date[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e employees; missing text; result date[];
BEGIN
 SELECT * INTO e FROM employees WHERE id=p_employee;
 IF e.id IS NULL THEN RAISE EXCEPTION 'Employee not found'; END IF;
 IF e.type IS DISTINCT FROM 'Full-Time' THEN RAISE EXCEPTION 'Leave records apply to full-time staff only'; END IF;
 IF p_start IS NULL OR p_end IS NULL THEN RAISE EXCEPTION 'Choose the leave start and end dates'; END IF;
 IF p_end<p_start THEN RAISE EXCEPTION 'End date is before the start date'; END IF;
 IF p_end-p_start>366 THEN RAISE EXCEPTION 'Leave cannot be longer than one year'; END IF;
 IF e.join_date IS NOT NULL AND p_start<e.join_date THEN RAISE EXCEPTION 'Leave starts before the joining date (%)',to_char(e.join_date,'DD/MM/YYYY'); END IF;
 IF e.resign_date IS NOT NULL AND p_end>e.resign_date THEN RAISE EXCEPTION 'Leave ends after the resigned date (%)',to_char(e.resign_date,'DD/MM/YYYY'); END IF;
 IF p_week IS NOT NULL AND NOT payroll_internal.leave_week_ok(p_week) THEN RAISE EXCEPTION 'Choose at least one working day'; END IF;
 SELECT string_agg(to_char(to_date(mm,'YYYY-MM'),'MM/YYYY'),', ' ORDER BY mm) INTO missing FROM (
  SELECT DISTINCT to_char(dt,'YYYY-MM') mm FROM generate_series(p_start::timestamp,p_end::timestamp,'1 day') dt) q
  WHERE coalesce(payroll_internal.working_week(p_employee,q.mm),p_week) IS NULL OR cardinality(coalesce(payroll_internal.working_week(p_employee,q.mm),p_week))=0;
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'Set the working week for % to count leave days',missing USING ERRCODE='LV002'; END IF;
 IF EXISTS(SELECT 1 FROM leave_requests WHERE employee_id=p_employee AND status<>'Rejected' AND start_date<=p_end AND end_date>=p_start) THEN RAISE EXCEPTION 'Leave is already recorded on these dates'; END IF;
 IF EXISTS(SELECT 1 FROM payroll_records WHERE employee_id=p_employee AND is_locked AND run_id IN(SELECT id FROM payroll_runs WHERE cutoff>=p_start AND period>=to_char(p_start,'YYYY-MM'))) THEN RAISE EXCEPTION 'Payroll for these dates is confirmed; use a payroll correction'; END IF;
 SELECT coalesce(array_agg(dt::date ORDER BY dt),'{}') INTO result FROM generate_series(p_start::timestamp,p_end::timestamp,'1 day') dt
  WHERE extract(dow from dt)::integer=ANY(coalesce(payroll_internal.working_week(p_employee,to_char(dt,'YYYY-MM')),p_week))
  AND NOT EXISTS(SELECT 1 FROM public_holidays h WHERE h.date=dt::date AND h.country='Singapore');
 IF cardinality(result)=0 THEN RAISE EXCEPTION 'No working days in this range'; END IF;
 RETURN result;
END $$;

DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('payroll_internal.salary_amount(text,text)'::regprocedure) INTO d;
 IF strpos(d,'ANY(e.payroll_working_days)')=0 THEN RAISE EXCEPTION 'Salary working-week patch missing'; END IF;
 d:=replace(d,'IF NOT FOUND OR e.type<>''Full-Time'' OR cardinality(e.payroll_working_days)=0 OR e.payroll_working_days IS NULL THEN','IF NOT FOUND OR e.type<>''Full-Time'' OR payroll_internal.working_week(p_employee,p_period) IS NULL OR cardinality(payroll_internal.working_week(p_employee,p_period))=0 THEN');
 d:=replace(d,'ANY(e.payroll_working_days)','ANY(payroll_internal.working_week(p_employee,p_period))');
 EXECUTE d;
 SELECT pg_get_functiondef('payroll_internal.no_pay_amount(text,text,text)'::regprocedure) INTO d;
 IF strpos(d,'e.payroll_working_days:=coalesce(o.working_days,e.payroll_working_days);')=0 THEN RAISE EXCEPTION 'No-pay working-week patch missing'; END IF;
 d:=replace(d,'IF p_period<>p_current AND o.working_days IS NULL AND','IF p_period<>p_current AND payroll_internal.working_week(p_employee,p_period) IS NULL AND');
 d:=replace(d,'e.payroll_working_days:=coalesce(o.working_days,e.payroll_working_days);','e.payroll_working_days:=payroll_internal.working_week(p_employee,p_period);');
 EXECUTE d;
END $$;

CREATE OR REPLACE FUNCTION payroll_internal.allowance_items(p_employee text,p_period text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE state jsonb; m text; ov jsonb; r record; key text;
BEGIN
 IF p_period IS NULL OR p_period !~ '^(19|20)[0-9]{2}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Choose a valid payroll month'; END IF;
 SELECT coalesce(jsonb_agg(item ORDER BY item->>'name'),'[]'::jsonb) INTO state FROM (
  SELECT DISTINCT ON(lower(btrim(name))) jsonb_build_object('name',btrim(name),'amount',amount,'scope','recurring','id',id,'origin_month',effective_month,'baseline',true) AS item
  FROM employee_allowance_changes WHERE employee_id=p_employee AND baseline AND effective_month<=p_period
  ORDER BY lower(btrim(name)),effective_month DESC,change_order DESC
 ) initial_items;
 FOR m IN
  SELECT effective_month FROM employee_allowance_changes WHERE employee_id=p_employee AND NOT baseline AND effective_month<=p_period
  UNION SELECT month FROM payroll_monthly_overrides WHERE employee_id=p_employee AND allowances IS NOT NULL AND month<=p_period
  ORDER BY 1
 LOOP
  SELECT allowances INTO ov FROM payroll_monthly_overrides WHERE employee_id=p_employee AND month=m;
  IF ov IS NOT NULL THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('name',btrim(x->>'name'),'amount',(x->>'amount')::numeric,'scope',coalesce(x->>'scope','month'),'id',x->>'id','origin_month',m,'baseline',false) ORDER BY x->>'name'),'[]'::jsonb) INTO state FROM jsonb_array_elements(ov) x;
  END IF;
  FOR r IN SELECT id,name,amount,scope FROM employee_allowance_changes WHERE employee_id=p_employee AND effective_month=m AND NOT baseline ORDER BY change_order LOOP
   key:=lower(btrim(r.name));
   SELECT coalesce(jsonb_agg(item ORDER BY item->>'name'),'[]'::jsonb) INTO state FROM (
    SELECT item FROM jsonb_array_elements(state) WHERE lower(btrim(item->>'name'))<>key
    UNION ALL
    SELECT jsonb_build_object('name',btrim(r.name),'amount',r.amount,'scope',r.scope,'id',r.id,'origin_month',m,'baseline',false)
   ) replaced;
  END LOOP;
 END LOOP;
 RETURN coalesce((SELECT jsonb_agg(item ORDER BY item->>'name') FROM jsonb_array_elements(state) WHERE (item->>'amount')::numeric>0),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION payroll_internal.allowance_period_guard(p_employee text,p_period text,p_scope text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM public._payroll_guard();
 PERFORM 1 FROM employees WHERE id=p_employee FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Employee not found'; END IF;
 IF p_period !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' OR p_scope NOT IN('month','recurring') THEN RAISE EXCEPTION 'Choose a valid payroll month and scope'; END IF;
 IF EXISTS(SELECT 1 FROM payroll_records WHERE employee_id=p_employee AND (is_locked OR salary_paid) AND payroll_internal.month_key(month)>=p_period)
  OR EXISTS(SELECT 1 FROM payroll_source_allocations WHERE employee_id=p_employee AND state IN('reserved','paid') AND source_type IN('salary','allowances') AND earning_month>=p_period) THEN
  RAISE EXCEPTION 'Allowance affects confirmed payroll; use a payroll correction';
 END IF;
END $$;

ALTER FUNCTION payroll_internal.payroll_run_bundle(uuid) RENAME TO _continuity_run_bundle;
CREATE FUNCTION payroll_internal.payroll_run_bundle(p_run_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE b jsonb;
BEGIN
 PERFORM public._payroll_guard();
 b:=payroll_internal._continuity_run_bundle(p_run_id)-'fingerprint';
 b:=b||jsonb_build_object('working_weeks',coalesce((SELECT jsonb_agg(jsonb_build_object('employee_id',e->>'id','month',to_char(m,'YYYY-MM'))||payroll_internal.working_week_details(e->>'id',to_char(m,'YYYY-MM')) ORDER BY e->>'id',m) FROM jsonb_array_elements(b->'employees') e CROSS JOIN LATERAL generate_series((substring(b->'run'->>'period',1,4)||'-01-01')::date,(b->'run'->>'period'||'-01')::date,'1 month') m),'[]'::jsonb));
 RETURN b||jsonb_build_object('fingerprint',md5((b-'run')::text));
END $$;
REVOKE ALL ON FUNCTION payroll_internal.payroll_run_bundle(uuid),payroll_internal._continuity_run_bundle(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION payroll_internal.payroll_run_bundle(uuid) TO authenticated;
