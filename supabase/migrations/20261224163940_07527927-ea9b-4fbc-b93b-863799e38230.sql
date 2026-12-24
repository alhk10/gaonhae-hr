ALTER FUNCTION public.payroll_payslip_records(integer,text,integer) SET SCHEMA payroll_internal;
REVOKE ALL ON FUNCTION payroll_internal.payroll_payslip_records(integer,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION payroll_internal.payroll_payslip_records(integer,text,integer) TO authenticated;
CREATE FUNCTION public.payroll_payslip_records(p_year integer,p_employee text DEFAULT NULL,p_page integer DEFAULT 0) RETURNS jsonb LANGUAGE sql SET search_path=public AS $$ SELECT payroll_internal.payroll_payslip_records(p_year,p_employee,p_page) $$;
REVOKE ALL ON FUNCTION public.payroll_payslip_records(integer,text,integer) FROM PUBLIC,anon;GRANT EXECUTE ON FUNCTION public.payroll_payslip_records(integer,text,integer) TO authenticated;