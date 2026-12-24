CREATE OR REPLACE FUNCTION payroll_internal.casual_period_guard(p_employee text,p_period text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e employees;
BEGIN
 PERFORM public._payroll_guard();
 SELECT * INTO e FROM employees WHERE id=p_employee FOR UPDATE;
 IF NOT FOUND OR e.type<>'Casual' THEN RAISE EXCEPTION 'Casual employee not found'; END IF;
 IF p_period IS NULL OR p_period !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Choose a valid payroll month'; END IF;
 IF EXISTS(SELECT 1 FROM payroll_records WHERE employee_id=p_employee AND is_locked AND payroll_internal.month_key(month)=p_period)
  OR EXISTS(SELECT 1 FROM payroll_source_allocations WHERE employee_id=p_employee AND source_type='slot' AND earning_month=p_period AND state IN('reserved','paid')) THEN
  RAISE EXCEPTION 'Confirmed payroll cannot be changed; use a supplemental run';
 END IF;
END $$;

CREATE OR REPLACE FUNCTION payroll_internal.payroll_save_casual_work(p_employee text,p_date date,p_branch text,p_check_in time,p_check_out time,p_booking_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e employees; b slot_bookings_new; selected_branch_name text; aid integer; amount numeric; period text:=to_char(p_date,'YYYY-MM');
BEGIN
 PERFORM payroll_internal.casual_period_guard(p_employee,period);
 SELECT * INTO e FROM employees WHERE id=p_employee;
 IF p_date IS NULL OR p_date>(now() AT TIME ZONE 'Asia/Singapore')::date THEN RAISE EXCEPTION 'Choose a work date that has passed'; END IF;
 IF e.join_date IS NOT NULL AND p_date<e.join_date OR e.resign_date IS NOT NULL AND p_date>e.resign_date THEN RAISE EXCEPTION 'Work date is outside employment dates'; END IF;
 IF p_check_in IS NULL OR p_check_out IS NULL OR p_check_out<=p_check_in THEN RAISE EXCEPTION 'Clock-out must be after clock-in'; END IF;
 SELECT name INTO selected_branch_name FROM branches WHERE id=p_branch;
 IF selected_branch_name IS NULL THEN RAISE EXCEPTION 'Choose a valid branch'; END IF;
 IF EXISTS(SELECT 1 FROM slot_bookings_new WHERE employee_id=p_employee AND date=p_date AND status='approved' AND id IS DISTINCT FROM p_booking_id) THEN RAISE EXCEPTION 'An approved booking already exists on this date'; END IF;
 IF NOT EXISTS(SELECT 1 FROM slot_booking_pricing_config WHERE branch_id=p_branch AND is_active AND day_of_week=extract(dow from p_date)::integer) THEN RAISE EXCEPTION 'No slot pricing is configured for this branch and weekday'; END IF;
 IF p_booking_id IS NOT NULL THEN
  SELECT * INTO b FROM slot_bookings_new WHERE id=p_booking_id FOR UPDATE;
  IF NOT FOUND OR b.employee_id<>p_employee THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF b.date<>p_date THEN RAISE EXCEPTION 'Remove and add the booking to change its date'; END IF;
  UPDATE slot_bookings_new SET branch_id=p_branch,branch_name=selected_branch_name,status='approved',updated_at=now(),notes=coalesce(nullif(btrim(notes),''),'Payroll attendance') WHERE id=b.id;
 ELSE
  INSERT INTO slot_bookings_new(id,employee_id,employee_name,branch_id,branch_name,date,status,booked_on,approved_by,approved_on,notes)
  VALUES('ADMIN_PAYROLL_'||gen_random_uuid(),p_employee,coalesce(nullif(btrim(e.display_name),''),e.name),p_branch,selected_branch_name,p_date,'approved',now(),auth.uid(),now(),'Admin booking from payroll attendance') RETURNING * INTO b;
 END IF;
 SELECT count(*) INTO aid FROM attendance WHERE employee_id=p_employee AND date=p_date;
 IF aid>1 THEN RAISE EXCEPTION 'Multiple attendance records exist; use a database correction'; END IF;
 UPDATE attendance SET check_in=p_check_in,check_out=p_check_out,status='Present',hours_worked=round((extract(epoch FROM (p_check_out-p_check_in))/3600)::numeric,2),location=selected_branch_name WHERE employee_id=p_employee AND date=p_date;
 IF NOT FOUND THEN INSERT INTO attendance(employee_id,date,check_in,check_out,status,hours_worked,location) VALUES(p_employee,p_date,p_check_in,p_check_out,'Present',round((extract(epoch FROM (p_check_out-p_check_in))/3600)::numeric,2),selected_branch_name); END IF;
 SELECT payroll_internal.slot_amount(p_employee,b.id,period) INTO amount;
 INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_casual_work_save',jsonb_build_object('employee',p_employee,'booking',b.id,'date',p_date,'branch',p_branch,'check_in',p_check_in,'check_out',p_check_out,'amount',amount));
 RETURN jsonb_build_object('booking_id',b.id,'amount',coalesce(amount,0));
END $$;

CREATE OR REPLACE FUNCTION payroll_internal.payroll_remove_casual_work(p_employee text,p_booking_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b slot_bookings_new; old_attendance jsonb;
BEGIN
 SELECT * INTO b FROM slot_bookings_new WHERE id=p_booking_id AND employee_id=p_employee FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Booking not found'; END IF;
 PERFORM payroll_internal.casual_period_guard(p_employee,to_char(b.date,'YYYY-MM'));
 SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]') INTO old_attendance FROM attendance a WHERE employee_id=p_employee AND date=b.date;
 INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_casual_work_remove',jsonb_build_object('employee',p_employee,'booking',b.id,'date',b.date,'attendance',old_attendance));
 DELETE FROM attendance WHERE employee_id=p_employee AND date=b.date;
 UPDATE slot_bookings_new SET status='cancelled',updated_at=now(),notes=concat_ws(' · ',nullif(btrim(notes),''),'Removed by payroll review') WHERE id=b.id;
END $$;

CREATE FUNCTION public.payroll_save_casual_work(p_employee text,p_date date,p_branch text,p_check_in time,p_check_out time,p_booking_id text DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT payroll_internal.payroll_save_casual_work(p_employee,p_date,p_branch,p_check_in,p_check_out,p_booking_id) $$;
CREATE FUNCTION public.payroll_remove_casual_work(p_employee text,p_booking_id text) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT payroll_internal.payroll_remove_casual_work(p_employee,p_booking_id) $$;
REVOKE ALL ON FUNCTION public.payroll_save_casual_work(text,date,text,time,time,text),public.payroll_remove_casual_work(text,text),payroll_internal.payroll_save_casual_work(text,date,text,time,time,text),payroll_internal.payroll_remove_casual_work(text,text),payroll_internal.casual_period_guard(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.payroll_save_casual_work(text,date,text,time,time,text),public.payroll_remove_casual_work(text,text) TO authenticated;

CREATE OR REPLACE FUNCTION payroll_internal.holiday_recount_2026()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public._payroll_guard();
 WITH official(holiday_date,name) AS (VALUES
  ('2026-01-01'::date,'New Year''s Day'),('2026-02-17'::date,'Chinese New Year Day 1'),('2026-02-18'::date,'Chinese New Year Day 2'),
  ('2026-03-21'::date,'Hari Raya Puasa'),('2026-04-03'::date,'Good Friday'),('2026-05-01'::date,'Labour Day'),
  ('2026-05-27'::date,'Hari Raya Haji'),('2026-05-31'::date,'Vesak Day'),('2026-06-01'::date,'Vesak Day holiday'),
  ('2026-08-09'::date,'National Day'),('2026-08-10'::date,'National Day holiday'),('2026-11-08'::date,'Deepavali'),
  ('2026-11-09'::date,'Deepavali holiday'),('2026-12-25'::date,'Christmas Day')),
 leave_base AS (SELECT l.* FROM leave_requests l JOIN employees e ON e.id=l.employee_id WHERE l.status='Approved' AND e.type='Full-Time' AND l.start_date<='2026-12-31' AND l.end_date>='2026-01-01'),
 calculations AS (
  SELECT l.id,l.employee_id,l.type,l.start_date,l.end_date,l.days_requested,
   ARRAY(SELECT dt::date FROM generate_series(l.start_date::timestamp,l.end_date::timestamp,'1 day') dt WHERE extract(dow from dt)::integer=ANY(payroll_internal.working_week(l.employee_id,to_char(dt,'YYYY-MM'))) AND NOT EXISTS(SELECT 1 FROM public_holidays h WHERE h.date=dt::date AND h.country='Singapore')) current_dates,
   ARRAY(SELECT dt::date FROM generate_series(l.start_date::timestamp,l.end_date::timestamp,'1 day') dt WHERE extract(dow from dt)::integer=ANY(payroll_internal.working_week(l.employee_id,to_char(dt,'YYYY-MM'))) AND NOT EXISTS(SELECT 1 FROM official o WHERE o.holiday_date=dt::date)) proposed_dates
  FROM leave_base l),
 affected AS (
  SELECT c.*,EXISTS(SELECT 1 FROM payroll_records pr WHERE pr.employee_id=c.employee_id AND pr.is_locked AND payroll_internal.month_key(pr.month) BETWEEN to_char(c.start_date,'YYYY-MM') AND to_char(c.end_date,'YYYY-MM')) locked,
   (SELECT coalesce(sum(l.days_requested),0) FROM leave_base l WHERE l.employee_id=c.employee_id AND l.type='Annual Leave' AND l.start_date<='2026-12-31' AND l.end_date>='2026-01-01') annual_before
  FROM calculations c WHERE c.current_dates IS DISTINCT FROM c.proposed_dates OR c.days_requested<>cardinality(c.proposed_dates))
 SELECT jsonb_build_object(
  'current_holidays',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'date',date) ORDER BY date) FROM public_holidays WHERE country='Singapore' AND year=2026),'[]'),
  'proposed_holidays',coalesce((SELECT jsonb_agg(jsonb_build_object('name',name,'date',holiday_date) ORDER BY holiday_date) FROM official),'[]'),
  'changes',coalesce((SELECT jsonb_agg(change ORDER BY change->>'date') FROM (
   SELECT jsonb_build_object('action','add','date',holiday_date,'name',name) change FROM official o WHERE NOT EXISTS(SELECT 1 FROM public_holidays h WHERE h.country='Singapore' AND h.year=2026 AND h.date=o.holiday_date)
   UNION ALL SELECT jsonb_build_object('action','remove','date',date,'name',name) FROM public_holidays h WHERE h.country='Singapore' AND h.year=2026 AND NOT EXISTS(SELECT 1 FROM official o WHERE o.holiday_date=h.date)
   UNION ALL SELECT jsonb_build_object('action','rename','date',h.date,'name',h.name,'proposed_name',o.name) FROM public_holidays h JOIN official o ON o.holiday_date=h.date WHERE h.country='Singapore' AND h.year=2026 AND h.name<>o.name
  ) changes),'[]'),
  'leave',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'employee_id',employee_id,'type',type,'start_date',start_date,'end_date',end_date,'saved_days',days_requested,'current_days',cardinality(current_dates),'proposed_days',cardinality(proposed_dates),'current_dates',current_dates,'proposed_dates',proposed_dates,'locked',locked,'annual_before',annual_before,'annual_after',annual_before-days_requested+cardinality(proposed_dates)) ORDER BY start_date,id) FROM affected),'[]')
 ) INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.payroll_holiday_recount_preview() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT payroll_internal.holiday_recount_2026() $$;

CREATE OR REPLACE FUNCTION payroll_internal.payroll_holiday_recount_apply(p_fingerprint text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE preview jsonb; x jsonb; expected text;
BEGIN
 PERFORM public._payroll_guard();
 IF public.get_current_user_role() IS DISTINCT FROM 'superadmin' THEN RAISE EXCEPTION 'Superadmin approval is required'; END IF;
 preview:=payroll_internal.holiday_recount_2026(); expected:=md5(preview::text);
 IF nullif(btrim(p_fingerprint),'') IS NULL OR p_fingerprint<>expected THEN RAISE EXCEPTION 'Holiday or leave records changed; review the new preview'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(preview->'leave') x WHERE (x->>'locked')::boolean) THEN RAISE EXCEPTION 'Confirmed payroll is affected; use a payroll correction'; END IF;
 DELETE FROM public_holidays h WHERE h.country='Singapore' AND h.year=2026 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(preview->'proposed_holidays') p WHERE (p->>'date')::date=h.date);
 FOR x IN SELECT value FROM jsonb_array_elements(preview->'proposed_holidays') LOOP
  UPDATE public_holidays SET name=x->>'name',is_monday_holiday=extract(dow FROM (x->>'date')::date)=1,updated_at=now() WHERE country='Singapore' AND year=2026 AND date=(x->>'date')::date;
  IF NOT FOUND THEN INSERT INTO public_holidays(name,date,year,country,is_monday_holiday) VALUES(x->>'name',(x->>'date')::date,2026,'Singapore',extract(dow FROM (x->>'date')::date)=1); END IF;
 END LOOP;
 FOR x IN SELECT value FROM jsonb_array_elements(preview->'leave') LOOP
  UPDATE leave_requests SET days_requested=(x->>'proposed_days')::integer WHERE id=(x->>'id')::integer AND status='Approved';
 END LOOP;
 INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_holiday_recount_2026',jsonb_build_object('fingerprint',expected,'changes',preview->'changes','leave',preview->'leave'));
 RETURN preview;
END $$;
CREATE FUNCTION public.payroll_holiday_recount_apply(p_fingerprint text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT payroll_internal.payroll_holiday_recount_apply(p_fingerprint) $$;
REVOKE ALL ON FUNCTION public.payroll_holiday_recount_preview(),public.payroll_holiday_recount_apply(text),payroll_internal.holiday_recount_2026(),payroll_internal.payroll_holiday_recount_apply(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.payroll_holiday_recount_preview(),public.payroll_holiday_recount_apply(text) TO authenticated;

ALTER FUNCTION payroll_internal.payroll_run_bundle(uuid) RENAME TO _work_run_bundle;
CREATE FUNCTION payroll_internal.payroll_run_bundle(p_run_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE b jsonb;
BEGIN
 PERFORM public._payroll_guard();
 b:=payroll_internal._work_run_bundle(p_run_id)-'fingerprint';
 b:=b||jsonb_build_object('branches',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'country',country) ORDER BY name) FROM branches),'[]'));
 RETURN b||jsonb_build_object('fingerprint',md5((b-'run')::text));
END $$;
REVOKE ALL ON FUNCTION payroll_internal.payroll_run_bundle(uuid),payroll_internal._work_run_bundle(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION payroll_internal.payroll_run_bundle(uuid) TO authenticated;
