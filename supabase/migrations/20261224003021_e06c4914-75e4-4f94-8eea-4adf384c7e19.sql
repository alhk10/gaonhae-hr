CREATE OR REPLACE FUNCTION payroll_internal.payroll_save_casual_work(p_employee text,p_date date,p_branch text,p_check_in time,p_check_out time,p_booking_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e employees; b slot_bookings_new; selected_branch_name text; aid integer; amount numeric; period text:=to_char(p_date,'YYYY-MM');
BEGIN
 PERFORM payroll_internal.casual_period_guard(p_employee,period);
 SELECT * INTO e FROM employees WHERE id=p_employee;
 IF p_date IS NULL OR p_date>(now() AT TIME ZONE 'Asia/Singapore')::date THEN RAISE EXCEPTION 'Choose a work date that has passed'; END IF;
 IF (e.join_date IS NOT NULL AND p_date<e.join_date) OR (e.resign_date IS NOT NULL AND p_date>e.resign_date) THEN RAISE EXCEPTION 'Work date is outside employment dates'; END IF;
 IF p_check_in IS NULL OR p_check_out IS NULL OR p_check_out<=p_check_in THEN RAISE EXCEPTION 'Clock-out must be after clock-in'; END IF;
 SELECT name INTO selected_branch_name FROM branches WHERE id=p_branch;
 IF selected_branch_name IS NULL THEN RAISE EXCEPTION 'Choose a valid branch'; END IF;
 IF NOT EXISTS(SELECT 1 FROM slot_booking_pricing_config WHERE is_active AND effective_from<=p_date) THEN RAISE EXCEPTION 'No effective slot pricing is configured for this date'; END IF;
 IF EXISTS(SELECT 1 FROM slot_bookings_new WHERE employee_id=p_employee AND date=p_date AND status='approved' AND id IS DISTINCT FROM p_booking_id) THEN RAISE EXCEPTION 'An approved booking already exists on this date'; END IF;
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
 SELECT payroll_internal.slot_amount(p_employee,b.id) INTO amount;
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
 IF (SELECT count(*) FROM slot_bookings_new WHERE employee_id=p_employee AND date=b.date AND status='approved')<>1 THEN RAISE EXCEPTION 'Multiple approved bookings need a database correction'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]') INTO old_attendance FROM attendance a WHERE employee_id=p_employee AND date=b.date;
 INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_casual_work_remove',jsonb_build_object('employee',p_employee,'booking',b.id,'date',b.date,'attendance',old_attendance));
 DELETE FROM attendance WHERE employee_id=p_employee AND date=b.date;
 UPDATE slot_bookings_new SET status='cancelled',updated_at=now(),notes=concat_ws(' · ',nullif(btrim(notes),''),'Removed by payroll review') WHERE id=b.id;
END $$;

CREATE OR REPLACE FUNCTION public.payroll_holiday_recount_preview() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$
 SELECT payroll_internal.holiday_recount_2026()||jsonb_build_object('fingerprint',md5(payroll_internal.holiday_recount_2026()::text))
$$;
