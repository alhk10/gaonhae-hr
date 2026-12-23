ALTER FUNCTION public.payroll_set_resignation(text,date) SET SCHEMA payroll_internal;
ALTER FUNCTION public.payroll_update_monthly_salary(text,numeric,date) SET SCHEMA payroll_internal;
CREATE FUNCTION public.payroll_set_resignation(p_employee text,p_date date) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT payroll_internal.payroll_set_resignation(p_employee,p_date) $$;
CREATE FUNCTION public.payroll_update_monthly_salary(p_employee text,p_salary numeric,p_start date) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT payroll_internal.payroll_update_monthly_salary(p_employee,p_salary,p_start) $$;
REVOKE ALL ON FUNCTION public.payroll_set_resignation(text,date),public.payroll_update_monthly_salary(text,numeric,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.payroll_set_resignation(text,date),public.payroll_update_monthly_salary(text,numeric,date) TO authenticated;