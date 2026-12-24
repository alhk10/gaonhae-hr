CREATE OR REPLACE FUNCTION payroll_internal.leave_working_dates(p_employee text,p_start date,p_end date,p_week integer[] DEFAULT NULL)
RETURNS date[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public' AS $$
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
  WHERE coalesce(nullif(payroll_internal.working_week(p_employee,q.mm),'{}'::integer[]),p_week) IS NULL
    OR cardinality(coalesce(nullif(payroll_internal.working_week(p_employee,q.mm),'{}'::integer[]),p_week))=0;
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'Set the working week for % to count leave days',missing USING ERRCODE='LV002'; END IF;
 IF EXISTS(SELECT 1 FROM leave_requests WHERE employee_id=p_employee AND status<>'Rejected' AND start_date<=p_end AND end_date>=p_start) THEN RAISE EXCEPTION 'Leave is already recorded on these dates'; END IF;
 IF EXISTS(SELECT 1 FROM payroll_records WHERE employee_id=p_employee AND is_locked AND run_id IN(SELECT id FROM payroll_runs WHERE cutoff>=p_start AND period>=to_char(p_start,'YYYY-MM'))) THEN RAISE EXCEPTION 'Payroll for these dates is confirmed; use a payroll correction'; END IF;
 SELECT coalesce(array_agg(dt::date ORDER BY dt),'{}') INTO result FROM generate_series(p_start::timestamp,p_end::timestamp,'1 day') dt
  WHERE extract(dow from dt)::integer=ANY(coalesce(nullif(payroll_internal.working_week(p_employee,to_char(dt,'YYYY-MM')),'{}'::integer[]),p_week))
  AND NOT EXISTS(SELECT 1 FROM public_holidays h WHERE h.date=dt::date AND h.country='Singapore');
 IF cardinality(result)=0 THEN RAISE EXCEPTION 'No working days in this range'; END IF;
 RETURN result;
END $$;