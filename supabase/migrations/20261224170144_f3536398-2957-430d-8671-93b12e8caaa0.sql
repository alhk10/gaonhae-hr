CREATE OR REPLACE FUNCTION payroll_internal.record_period(p_month text, p_year integer)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $f$ SELECT CASE WHEN p_month ~ '^(0?[1-9]|1[0-2])$' THEN p_year::text||'-'||lpad(p_month,2,'0') ELSE payroll_internal.month_key(p_month) END $f$;
REVOKE ALL ON FUNCTION payroll_internal.record_period(text,integer) FROM PUBLIC, anon;

-- One saved payroll record in the shape every payslip and history screen reads.
CREATE OR REPLACE FUNCTION payroll_internal.payslip_json(r public.payroll_records)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$
SELECT jsonb_build_object('id',r.id,'employee_id',r.employee_id,'month',r.month,'year',r.year,'status',r.status,'run_id',r.run_id,'kind',(SELECT kind FROM payroll_runs WHERE id=r.run_id),'is_locked',r.is_locked,'salary_paid',r.salary_paid,'cpf_paid',r.cpf_paid,'salary_paid_at',r.salary_paid_at,'payroll_data',r.payroll_data,'created_at',r.created_at,'updated_at',r.updated_at,
 'employee_name',coalesce(r.payroll_data->>'displayName',e.display_name,r.payroll_data->>'name',e.name),'employee_type',coalesce(r.payroll_data->>'type',r.payroll_data->>'employeeType',e.type),'employee_email',e.email,
 'employee',jsonb_build_object('id',e.id,'name',e.name,'nric',e.nric,'position',e.position,'bank_name',e.bank_name,'bank_account',e.bank_account),
 'fallback_data',CASE WHEN r.salary_paid AND NOT(r.payroll_data ? 'netSalary' OR r.payroll_data ? 'netPay') THEN (SELECT w.payroll_data FROM payroll_records w WHERE w.employee_id=r.employee_id AND w.year=r.year AND w.run_id IS NULL AND w.id<>r.id AND payroll_internal.record_period(w.month,w.year)=payroll_internal.record_period(r.month,r.year) AND (w.payroll_data ? 'netPay' OR w.payroll_data ? 'netSalary') ORDER BY w.updated_at DESC LIMIT 1) END)
FROM employees e WHERE e.id=r.employee_id
$f$;
REVOKE ALL ON FUNCTION payroll_internal.payslip_json(public.payroll_records) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION payroll_internal.payroll_payslip_records(p_year integer, p_employee text DEFAULT NULL::text, p_page integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$
DECLARE admin_ok boolean; own text; BEGIN
admin_ok:=coalesce(has_admin_access('payroll'),false) OR get_current_user_role()='superadmin';own:=get_current_employee_id();
IF auth.uid() IS NULL OR (NOT coalesce(admin_ok,false) AND (own IS NULL OR p_employee IS DISTINCT FROM own)) THEN RAISE EXCEPTION 'Payslip access required';END IF;
IF p_year NOT BETWEEN 2000 AND 2099 OR p_page NOT BETWEEN 0 AND 10000 THEN RAISE EXCEPTION 'Choose a valid payslip year'; END IF;
RETURN coalesce((SELECT jsonb_agg(j) FROM (SELECT payroll_internal.payslip_json(r) j FROM payroll_records r JOIN employees e ON e.id=r.employee_id
WHERE r.year=p_year AND (p_employee IS NULL OR r.employee_id=p_employee) AND (admin_ok OR r.salary_paid)
ORDER BY r.id LIMIT 200 OFFSET p_page*200) q),'[]'); END $f$;

-- Staff who were due pay in the month but have neither a recorded payment nor a locked record.
CREATE OR REPLACE FUNCTION payroll_internal.unrecorded_staff(p_period text)
RETURNS TABLE(id text, name text, type text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$
SELECT e.id, coalesce(nullif(e.display_name,''),e.name), e.type FROM employees e
CROSS JOIN LATERAL (SELECT (p_period||'-01')::date AS d, ((p_period||'-01')::date+interval '1 month - 1 day')::date AS last) m
WHERE coalesce(e.join_date,m.d)<=m.last AND coalesce(e.resign_date,m.last)>=m.d
AND NOT EXISTS(SELECT 1 FROM payroll_records r WHERE r.employee_id=e.id AND (r.salary_paid OR r.run_id IS NOT NULL) AND payroll_internal.record_period(r.month,r.year)=p_period)
AND CASE WHEN payroll_internal.pay_basis(e.id,p_period)='monthly'
 THEN coalesce((SELECT o.base_salary FROM payroll_monthly_overrides o WHERE o.employee_id=e.id AND o.month=p_period LIMIT 1),CASE WHEN e.type='Casual' THEN (payroll_internal.casual_setting(e.id,p_period)).salary ELSE payroll_internal.dated_salary(e.id,p_period) END,e.base_salary,0)>0
 ELSE EXISTS(SELECT 1 FROM slot_bookings_new b JOIN attendance a ON a.employee_id=b.employee_id AND a.date=b.date WHERE b.employee_id=e.id AND b.date BETWEEN m.d AND m.last AND lower(b.status)='approved' AND a.status IN('Present','Late') AND a.check_in IS NOT NULL AND a.check_out IS NOT NULL) END
ORDER BY CASE WHEN e.type='Full-Time' THEN 0 ELSE 1 END, 2
$f$;
REVOKE ALL ON FUNCTION payroll_internal.unrecorded_staff(text) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION payroll_internal.payroll_saved_year(p_year integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$
DECLARE keys text[]:=ARRAY['netSalary','netPay','grossSalary','grossPay','approvedClaims','employeeCPF','employerCPF','totalCPF','cpfEmployee','cpfEmployer']; BEGIN
PERFORM _payroll_guard();
IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2099 THEN RAISE EXCEPTION 'Choose a valid payroll year'; END IF;
RETURN jsonb_build_object(
'records',coalesce((SELECT jsonb_agg((j-'employee'-'employee_email')||jsonb_build_object('payroll_data',coalesce((SELECT jsonb_object_agg(k,v) FROM jsonb_each(j->'payroll_data') x(k,v) WHERE k=ANY(keys)),'{}'),'fallback_data',CASE WHEN jsonb_typeof(j->'fallback_data')='object' THEN (SELECT jsonb_object_agg(k,v) FROM jsonb_each(j->'fallback_data') x(k,v) WHERE k=ANY(keys)) END)) FROM (SELECT payroll_internal.payslip_json(r) j FROM payroll_records r WHERE r.year=p_year AND (r.salary_paid OR r.run_id IS NOT NULL)) q),'[]'),
'runs',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'period',period,'kind',kind,'status',status,'payment_date',payment_date) ORDER BY period,created_at) FROM payroll_runs WHERE left(period,4)=p_year::text),'[]'),
'unrecorded',coalesce((SELECT jsonb_object_agg(p,(SELECT count(*) FROM payroll_internal.unrecorded_staff(p))) FROM (SELECT DISTINCT payroll_internal.record_period(month,year) p FROM payroll_records WHERE year=p_year AND run_id IS NULL AND salary_paid) m WHERE p IS NOT NULL),'{}')); END $f$;

CREATE OR REPLACE FUNCTION payroll_internal.payroll_saved_month(p_period text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$
DECLARE d date; BEGIN
PERFORM _payroll_guard();
IF p_period IS NULL OR p_period !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Choose a valid payroll month'; END IF;
d:=(p_period||'-01')::date;
RETURN jsonb_build_object(
'records',coalesce((SELECT jsonb_agg(payroll_internal.payslip_json(r)||jsonb_build_object('salary_paid_by',r.salary_paid_by,'cpf_paid_at',r.cpf_paid_at,'cpf_paid_by',r.cpf_paid_by)) FROM payroll_records r WHERE r.year=left(p_period,4)::integer AND (r.salary_paid OR r.run_id IS NOT NULL) AND payroll_internal.record_period(r.month,r.year)=p_period),'[]'),
'leave',coalesce((SELECT jsonb_agg(jsonb_build_object('id',l.id,'employee_id',l.employee_id,'type',l.type,'start_date',l.start_date,'end_date',l.end_date,'days_requested',l.days_requested,'leave_hours',l.leave_hours) ORDER BY l.start_date) FROM leave_requests l WHERE l.status='Approved' AND l.start_date<=(d+interval '1 month - 1 day')::date AND l.end_date>=d),'[]'),
'unrecorded',coalesce((SELECT jsonb_agg(to_jsonb(u)) FROM payroll_internal.unrecorded_staff(p_period) u),'[]')); END $f$;

CREATE OR REPLACE FUNCTION public.payroll_saved_year(p_year integer) RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public' AS $f$ SELECT payroll_internal.payroll_saved_year(p_year) $f$;
CREATE OR REPLACE FUNCTION public.payroll_saved_month(p_period text) RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public' AS $f$ SELECT payroll_internal.payroll_saved_month(p_period) $f$;
REVOKE ALL ON FUNCTION payroll_internal.payroll_saved_year(integer), payroll_internal.payroll_saved_month(text), public.payroll_saved_year(integer), public.payroll_saved_month(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION payroll_internal.payroll_saved_year(integer), payroll_internal.payroll_saved_month(text), public.payroll_saved_year(integer), public.payroll_saved_month(text) TO authenticated;

DO $do$
DECLARE def text; before text; old_rule text:=$x$IF r.kind='supplement' AND EXISTS(SELECT 1 FROM payroll_runs WHERE period=r.period AND kind='main' AND status='draft') THEN$x$;
new_rule text:=$x$IF r.kind='main' AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_rows)='array' THEN p_rows ELSE '[]' END) x JOIN payroll_records h ON h.employee_id=x->>'employeeId' WHERE h.run_id IS NULL AND h.salary_paid AND payroll_internal.record_period(h.month,h.year)=r.period) THEN RAISE EXCEPTION 'This employee already has a saved payment for the month. Use a supplement for corrections';END IF;
IF r.kind='supplement' AND EXISTS(SELECT 1 FROM payroll_runs m WHERE m.period=r.period AND m.kind='main' AND m.status='draft' AND NOT(m.editing_employee_ids='[]'::jsonb AND NOT EXISTS(SELECT 1 FROM payroll_records WHERE run_id=m.id) AND NOT EXISTS(SELECT 1 FROM payroll_run_reviews WHERE run_id=m.id) AND NOT EXISTS(SELECT 1 FROM payroll_payment_entries WHERE run_id=m.id) AND EXISTS(SELECT 1 FROM payroll_records h WHERE h.run_id IS NULL AND h.salary_paid AND payroll_internal.record_period(h.month,h.year)=m.period))) THEN$x$;
BEGIN
 def:=pg_get_functiondef('payroll_internal.payroll_confirm_run(uuid,text,jsonb)'::regprocedure); before:=def;
 def:=replace(def,old_rule,new_rule);
 IF def=before THEN RAISE EXCEPTION 'Payroll confirmation rule not found'; END IF;
 EXECUTE def;
END $do$;