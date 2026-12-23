CREATE TABLE public.employee_salary_changes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id text NOT NULL REFERENCES public.employees(id),
 salary numeric(12,2) NOT NULL,
 start_date date NOT NULL,
 effective_month text NOT NULL,
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(employee_id,effective_month)
);
GRANT SELECT ON public.employee_salary_changes TO authenticated;
GRANT ALL ON public.employee_salary_changes TO service_role;
ALTER TABLE public.employee_salary_changes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Payroll administrators read salary changes" ON public.employee_salary_changes FOR SELECT TO authenticated USING (public.get_current_user_role()='superadmin' OR public.has_admin_access('payroll'));
CREATE FUNCTION payroll_internal.salary_effective_month(p_date date) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT to_char(CASE WHEN extract(day from p_date)=1 THEN p_date ELSE (date_trunc('month',p_date)+interval '1 month')::date END,'YYYY-MM') $$;
CREATE FUNCTION payroll_internal.dated_salary(p_employee text,p_period text) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT salary FROM employee_salary_changes WHERE employee_id=p_employee AND effective_month<=p_period ORDER BY effective_month DESC LIMIT 1 $$;
REVOKE ALL ON FUNCTION payroll_internal.salary_effective_month(date),payroll_internal.dated_salary(text,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.payroll_update_monthly_salary(p_employee text,p_salary numeric,p_start date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e employees; m text;
BEGIN
 PERFORM public._payroll_guard();
 IF NOT (coalesce(public.has_admin_access('employees'),false) OR public.get_current_user_role()='superadmin') THEN RAISE EXCEPTION 'Employee administrator required'; END IF;
 LOCK TABLE employees,employee_salary_changes IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO e FROM employees WHERE id=p_employee FOR UPDATE;
 IF NOT FOUND OR e.type<>'Full-Time' THEN RAISE EXCEPTION 'Choose a full-time employee'; END IF;
 IF p_start IS NULL OR p_salary IS NULL OR p_salary<=0 OR round(p_salary,2)<>p_salary OR p_salary>9999999999.99 THEN RAISE EXCEPTION 'Enter a positive salary with at most two decimal places and a valid start date'; END IF;
 IF p_start<e.join_date OR p_start>coalesce(e.resign_date,p_start) THEN RAISE EXCEPTION 'Salary start date must be within employment dates'; END IF;
 m:=payroll_internal.salary_effective_month(p_start);
 IF EXISTS(SELECT 1 FROM employee_salary_changes WHERE employee_id=p_employee AND effective_month=m) THEN RAISE EXCEPTION 'A salary change already exists for this effective month'; END IF;
 IF EXISTS(SELECT 1 FROM payroll_records WHERE employee_id=p_employee AND (is_locked OR salary_paid) AND payroll_internal.month_key(month)>=m) THEN RAISE EXCEPTION 'Salary change affects confirmed payroll; use a payroll correction'; END IF;
 INSERT INTO employee_salary_changes(employee_id,salary,start_date,effective_month,created_by) VALUES(p_employee,p_salary,p_start,m,auth.uid());
 INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_salary_change',jsonb_build_object('employee',p_employee,'salary',p_salary,'start_date',p_start,'effective_month',m));
END $$;
CREATE FUNCTION public.payroll_set_resignation(p_employee text,p_date date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e employees; affected text;
BEGIN
 PERFORM public._payroll_guard();
 IF NOT (coalesce(public.has_admin_access('employees'),false) OR public.get_current_user_role()='superadmin') THEN RAISE EXCEPTION 'Employee administrator required'; END IF;
 LOCK TABLE employees IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO e FROM employees WHERE id=p_employee FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Employee not found'; END IF;
 IF p_date IS NULL OR p_date<=e.join_date THEN RAISE EXCEPTION 'Resigned date must be after the joining date'; END IF;
 IF e.resign_date=p_date THEN RETURN; END IF;
 affected:=to_char(least(p_date,coalesce(e.resign_date,p_date)),'YYYY-MM');
 IF EXISTS(SELECT 1 FROM payroll_records WHERE employee_id=p_employee AND (is_locked OR salary_paid) AND payroll_internal.month_key(month)>=affected) THEN RAISE EXCEPTION 'Resignation affects confirmed payroll; use a payroll correction'; END IF;
 IF EXISTS(SELECT 1 FROM employee_salary_changes WHERE employee_id=p_employee AND start_date>p_date) THEN RAISE EXCEPTION 'A salary change starts after this resigned date; review it first'; END IF;
 UPDATE employees SET resign_date=p_date,updated_at=now() WHERE id=p_employee;
 INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_resignation',jsonb_build_object('employee',p_employee,'before',e.resign_date,'resigned_date',p_date));
END $$;
REVOKE ALL ON FUNCTION public.payroll_update_monthly_salary(text,numeric,date),public.payroll_set_resignation(text,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.payroll_update_monthly_salary(text,numeric,date),public.payroll_set_resignation(text,date) TO authenticated;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('payroll_internal.salary_amount(text,text)'::regprocedure) INTO d;
 IF strpos(d,'base:=coalesce(o.base_salary,e.base_salary);')=0 THEN RAISE EXCEPTION 'Salary helper has changed'; END IF;
 d:=replace(d,'base:=coalesce(o.base_salary,e.base_salary);','base:=coalesce(o.base_salary,payroll_internal.dated_salary(p_employee,p_period),e.base_salary);'); EXECUTE d;
 SELECT pg_get_functiondef('payroll_internal.no_pay_amount(text,text,text)'::regprocedure) INTO d;
 d:=replace(d,'base:=coalesce(o.base_salary,e.base_salary);','base:=coalesce(o.base_salary,payroll_internal.dated_salary(p_employee,p_period),e.base_salary);');
 d:=replace(d,'base:=coalesce(o.base_salary,(h->>''contractBase'')::numeric,(h->>''baseSalary'')::numeric);','base:=coalesce(o.base_salary,payroll_internal.dated_salary(p_employee,p_period),(h->>''contractBase'')::numeric,(h->>''baseSalary'')::numeric);'); EXECUTE d;
 SELECT pg_get_functiondef('payroll_internal.payroll_run_bundle(uuid)'::regprocedure) INTO d;
 IF strpos(d,'RETURN b||jsonb_build_object')=0 THEN RAISE EXCEPTION 'Bundle helper has changed'; END IF;
 d:=replace(d,'RETURN b||jsonb_build_object','b:=b||jsonb_build_object(''salary_changes'',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.employee_id,s.effective_month) FROM employee_salary_changes s WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(b->''employees'') e WHERE e->>''id''=s.employee_id)),''[]''::jsonb)); RETURN b||jsonb_build_object'); EXECUTE d;
 SELECT pg_get_functiondef('payroll_internal.payroll_confirm_run(uuid,text,jsonb)'::regprocedure) INTO d;
 d:=replace(d,'LOCK TABLE public_holidays,','LOCK TABLE employee_salary_changes,public_holidays,'); EXECUTE d;
END $$;