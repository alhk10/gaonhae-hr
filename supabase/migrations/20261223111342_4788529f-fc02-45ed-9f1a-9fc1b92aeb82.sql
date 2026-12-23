CREATE OR REPLACE FUNCTION payroll_internal.leave_week_ok(p_week integer[]) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT p_week IS NOT NULL AND cardinality(p_week)>0 AND NOT EXISTS(SELECT 1 FROM unnest(p_week) x WHERE x IS NULL OR x NOT BETWEEN 0 AND 6) AND cardinality(p_week)=(SELECT count(DISTINCT x) FROM unnest(p_week) x) $$;

-- Validates one leave entry and returns its working dates (rest days and Singapore public holidays excluded).
CREATE OR REPLACE FUNCTION payroll_internal.leave_working_dates(p_employee text,p_start date,p_end date,p_week integer[] DEFAULT NULL)
RETURNS date[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e employees; m text; missing text; result date[];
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
  WHERE coalesce((SELECT o.working_days FROM payroll_monthly_overrides o WHERE o.employee_id=p_employee AND o.month=q.mm),e.payroll_working_days,p_week) IS NULL;
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'Set the working week for % to count leave days',missing USING ERRCODE='LV002'; END IF;
 IF EXISTS(SELECT 1 FROM leave_requests WHERE employee_id=p_employee AND status<>'Rejected' AND start_date<=p_end AND end_date>=p_start) THEN RAISE EXCEPTION 'Leave is already recorded on these dates'; END IF;
 IF EXISTS(SELECT 1 FROM payroll_records WHERE employee_id=p_employee AND is_locked AND run_id IN(SELECT id FROM payroll_runs WHERE cutoff>=p_start AND period>=to_char(p_start,'YYYY-MM'))) THEN RAISE EXCEPTION 'Payroll for these dates is confirmed; use a payroll correction'; END IF;
 SELECT coalesce(array_agg(dt::date ORDER BY dt),'{}') INTO result FROM generate_series(p_start::timestamp,p_end::timestamp,'1 day') dt
  WHERE extract(dow from dt)::integer=ANY(coalesce((SELECT o.working_days FROM payroll_monthly_overrides o WHERE o.employee_id=p_employee AND o.month=to_char(dt,'YYYY-MM')),e.payroll_working_days,p_week))
  AND NOT EXISTS(SELECT 1 FROM public_holidays h WHERE h.date=dt::date AND h.country='Singapore');
 IF cardinality(result)=0 THEN RAISE EXCEPTION 'No working days in this range'; END IF;
 RETURN result;
END $$;

-- Saves a supplied working week only for months that have none, and as the standard week when none exists.
CREATE OR REPLACE FUNCTION payroll_internal.leave_store_week(p_employee text,p_start date,p_end date,p_week integer[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m text; changed text[]:='{}'; std boolean:=false;
BEGIN
 IF p_week IS NULL THEN RETURN; END IF;
 IF NOT payroll_internal.leave_week_ok(p_week) THEN RAISE EXCEPTION 'Choose at least one working day'; END IF;
 IF (SELECT payroll_working_days FROM employees WHERE id=p_employee) IS NOT NULL THEN
  -- A standard week already covers months without their own week.
  NULL;
 ELSE
  FOR m IN SELECT DISTINCT to_char(dt,'YYYY-MM') FROM generate_series(p_start::timestamp,p_end::timestamp,'1 day') dt ORDER BY 1 LOOP
   IF EXISTS(SELECT 1 FROM payroll_monthly_overrides WHERE employee_id=p_employee AND month=m) THEN
    UPDATE payroll_monthly_overrides SET working_days=p_week,updated_at=now() WHERE employee_id=p_employee AND month=m AND working_days IS NULL;
    IF FOUND THEN changed:=changed||m; END IF;
   ELSE
    INSERT INTO payroll_monthly_overrides(employee_id,year,month,working_days) VALUES(p_employee,substring(m,1,4)::integer,m,p_week);
    changed:=changed||m;
   END IF;
  END LOOP;
  UPDATE employees SET payroll_working_days=p_week WHERE id=p_employee AND payroll_working_days IS NULL;
  std:=FOUND;
 END IF;
 IF std OR cardinality(changed)>0 THEN
  INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','leave_working_week',jsonb_build_object('employee',p_employee,'months',changed,'standard_week_set',std,'working_days',p_week));
 END IF;
END $$;

DROP FUNCTION IF EXISTS public.payroll_add_leave(text,text,date,date,text);
DROP FUNCTION IF EXISTS payroll_internal.payroll_add_leave(text,text,date,date,text);

CREATE FUNCTION payroll_internal.payroll_add_leave(p_employee text,p_type text,p_start date,p_end date,p_reason text,p_days integer[] DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE dates date[]; result integer;
BEGIN
 PERFORM public._payroll_guard();
 IF NOT (coalesce(public.has_admin_access('leave_management'),false) OR public.get_current_user_role()='superadmin') THEN RAISE EXCEPTION 'Leave administrator required to approve leave'; END IF;
 PERFORM 1 FROM employees WHERE id=p_employee FOR UPDATE;
 IF nullif(trim(p_reason),'') IS NULL THEN RAISE EXCEPTION 'Enter a reason for the leave'; END IF;
 IF NOT EXISTS(SELECT 1 FROM leave_types WHERE name=p_type AND is_active) THEN RAISE EXCEPTION 'Choose an active leave type'; END IF;
 dates:=payroll_internal.leave_working_dates(p_employee,p_start,p_end,p_days);
 PERFORM payroll_internal.leave_store_week(p_employee,p_start,p_end,p_days);
 INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status,reviewed_by,reviewed_date)
  VALUES(p_employee,p_type,p_start,p_end,cardinality(dates),trim(p_reason),'Approved',auth.jwt()->>'email',now()) RETURNING id INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.payroll_add_leave(p_employee text,p_type text,p_start date,p_end date,p_reason text,p_days integer[] DEFAULT NULL)
RETURNS integer LANGUAGE sql SET search_path TO 'public' AS $$ SELECT payroll_internal.payroll_add_leave(p_employee,p_type,p_start,p_end,p_reason,p_days) $$;

-- Bulk leave: always approved; annual leave beyond the remaining entitlement becomes Unpaid Leave.
CREATE FUNCTION payroll_internal.leave_bulk_add(p_employees text[],p_type text,p_start date,p_end date,p_reason text,p_days jsonb DEFAULT '{}'::jsonb,p_dry_run boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE emp text; e employees; week integer[]; dates date[]; n integer; remaining integer; annual integer; unpaid integer; reason text; needs_week boolean; out jsonb:='[]'::jsonb; who text:=auth.jwt()->>'email'; note text:=coalesce(nullif(trim(p_reason),''),'Bulk leave entry');
BEGIN
 IF auth.uid() IS NULL OR NOT (coalesce(public.has_admin_access('leave_management'),false) OR public.get_current_user_role()='superadmin') THEN RAISE EXCEPTION 'Leave administrator required'; END IF;
 IF p_employees IS NULL OR cardinality(p_employees)=0 THEN RAISE EXCEPTION 'Select at least one employee'; END IF;
 IF cardinality(p_employees)>200 THEN RAISE EXCEPTION 'Too many employees selected'; END IF;
 IF NOT EXISTS(SELECT 1 FROM leave_types WHERE name=p_type AND is_active) THEN RAISE EXCEPTION 'Choose an active leave type'; END IF;
 IF p_type='Annual Leave' AND NOT EXISTS(SELECT 1 FROM leave_types WHERE name='Unpaid Leave' AND is_active) THEN RAISE EXCEPTION 'Activate the Unpaid Leave type before adding bulk annual leave'; END IF;
 IF p_start IS NULL OR p_end IS NULL OR p_end<p_start THEN RAISE EXCEPTION 'Choose a valid date range'; END IF;
 IF p_type='Annual Leave' AND extract(year from p_start)<>extract(year from p_end) THEN RAISE EXCEPTION 'Enter each calendar year separately'; END IF;
 FOR emp IN SELECT DISTINCT x FROM unnest(p_employees) x ORDER BY 1 LOOP
  annual:=0; unpaid:=0; n:=0; reason:=NULL; needs_week:=false; e:=NULL;
  BEGIN
   SELECT * INTO e FROM employees WHERE id=emp FOR UPDATE;
   week:=CASE WHEN jsonb_typeof(p_days->emp)='array' THEN ARRAY(SELECT jsonb_array_elements_text(p_days->emp)::integer) ELSE NULL END;
   dates:=payroll_internal.leave_working_dates(emp,p_start,p_end,week);
   n:=cardinality(dates);
   PERFORM payroll_internal.leave_store_week(emp,p_start,p_end,week);
   IF p_type='Annual Leave' THEN
    remaining:=greatest(coalesce((SELECT final_annual_leave FROM public.calculate_annual_leave_entitlement(emp,extract(year from p_start)::integer)),0)
     -coalesce((SELECT sum(days_requested) FROM leave_requests WHERE employee_id=emp AND status='Approved' AND type='Annual Leave' AND extract(year from start_date)=extract(year from p_start)),0)::integer,0);
    annual:=least(n,remaining); unpaid:=n-annual;
    IF annual>0 THEN INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status,reviewed_by,reviewed_date)
     VALUES(emp,'Annual Leave',CASE WHEN unpaid=0 THEN p_start ELSE dates[1] END,CASE WHEN unpaid=0 THEN p_end ELSE dates[annual] END,annual,note,'Approved',who,now()); END IF;
    IF unpaid>0 THEN INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status,reviewed_by,reviewed_date)
     VALUES(emp,'Unpaid Leave',CASE WHEN annual=0 THEN p_start ELSE dates[annual+1] END,p_end,unpaid,note||': over annual limit','Approved',who,now()); END IF;
   ELSE
    annual:=0; unpaid:=0;
    INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status,reviewed_by,reviewed_date)
     VALUES(emp,p_type,p_start,p_end,n,note,'Approved',who,now());
   END IF;
   IF p_dry_run THEN RAISE EXCEPTION 'dry run' USING ERRCODE='LV001'; END IF;
  EXCEPTION
   WHEN SQLSTATE 'LV001' THEN NULL;
   WHEN SQLSTATE 'LV002' THEN reason:=SQLERRM; needs_week:=true; n:=0; annual:=0; unpaid:=0;
   WHEN raise_exception THEN reason:=SQLERRM; n:=0; annual:=0; unpaid:=0;
  END;
  out:=out||jsonb_build_object('employee_id',emp,'name',coalesce(nullif(e.display_name,''),e.name),'days',n,'annual_days',annual,'unpaid_days',unpaid,'needs_week',needs_week,'skipped_reason',reason);
 END LOOP;
 IF NOT p_dry_run THEN
  INSERT INTO security_audit_log(user_email,action,details) VALUES(who,'leave_bulk_add',jsonb_build_object('type',p_type,'start',p_start,'end',p_end,'results',out));
 END IF;
 RETURN out;
END $$;

CREATE FUNCTION public.leave_bulk_add(p_employees text[],p_type text,p_start date,p_end date,p_reason text DEFAULT NULL,p_days jsonb DEFAULT '{}'::jsonb,p_dry_run boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql SET search_path TO 'public' AS $$ SELECT payroll_internal.leave_bulk_add(p_employees,p_type,p_start,p_end,p_reason,p_days,p_dry_run) $$;

REVOKE ALL ON FUNCTION payroll_internal.leave_week_ok(integer[]),payroll_internal.leave_working_dates(text,date,date,integer[]),payroll_internal.leave_store_week(text,date,date,integer[]) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION payroll_internal.payroll_add_leave(text,text,date,date,text,integer[]),payroll_internal.leave_bulk_add(text[],text,date,date,text,jsonb,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.payroll_add_leave(text,text,date,date,text,integer[]),public.leave_bulk_add(text[],text,date,date,text,jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION payroll_internal.payroll_add_leave(text,text,date,date,text,integer[]),payroll_internal.leave_bulk_add(text[],text,date,date,text,jsonb,boolean) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.payroll_add_leave(text,text,date,date,text,integer[]),public.leave_bulk_add(text[],text,date,date,text,jsonb,boolean) TO authenticated,service_role;