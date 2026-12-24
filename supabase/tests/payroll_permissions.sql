-- Rollback-only: payroll and leave actions run with a signed-in user's own database rights.
-- Other suites run as the database owner, which hides missing permissions.
DO $$
DECLARE email text; br text; bid text; lid integer; hid integer; rid uuid; r jsonb; m text; missing text;
BEGIN
 -- Every caller-rights function, and every table safeguard, may run the payroll_internal functions it calls.
 SELECT string_agg(c.proname||' -> '||i.proname,', ') INTO missing
 FROM pg_proc c JOIN pg_proc i ON i.pronamespace='payroll_internal'::regnamespace AND c.prosrc LIKE '%payroll\_internal.'||replace(i.proname,'_','\_')||'(%'
 WHERE c.pronamespace IN('public'::regnamespace,'payroll_internal'::regnamespace) AND NOT c.prosecdef AND c.oid<>i.oid
  AND (has_function_privilege('authenticated',c.oid,'EXECUTE') OR c.prorettype='trigger'::regtype)
  AND NOT has_function_privilege('authenticated',i.oid,'EXECUTE');
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'Signed-in staff cannot run: %',missing; END IF;

 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 IF email IS NULL THEN RAISE EXCEPTION 'No test administrator available'; END IF;
 SELECT id INTO br FROM branches WHERE name='Balmoral';
 BEGIN
  INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days) VALUES
   ('__perm_full__','PERM FULL','PERM','PERM-RB-1','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST','1',ARRAY[1,2,3,4,5]),
   ('__perm_casual__','PERM CASUAL','PERM','PERM-RB-2','1990-01-01','Citizen','Casual',NULL,'2026-04-30','TEST','2',NULL);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000097','email',email,'role','authenticated')::text,true);
  INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status) VALUES('__perm_full__','Annual Leave','2026-07-13','2026-07-14',2,'Rollback only','Pending') RETURNING id INTO lid;
  PERFORM set_config('app.hourly_leave_write','on',true);
  INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status,leave_hours,hours_per_day) VALUES('__perm_casual__','Unpaid Leave','2026-07-13','2026-07-13',1,'Rollback only','Approved',4,4) RETURNING id INTO hid;
  PERFORM set_config('app.hourly_leave_write','off',true);

  SET LOCAL ROLE authenticated;
  -- Sunday 20/12/2026: a part slot pays less; correcting the clock-out to cover the slot pays S$92.
  r:=public.payroll_save_casual_work('__perm_casual__','2026-12-20',br,'07:40','14:48'); bid:=r->>'booking_id';
  IF (r->>'amount')::numeric<>65.01 THEN RAISE EXCEPTION 'Part-slot pay wrong: %',r; END IF;
  r:=public.payroll_save_casual_work('__perm_casual__','2026-12-20',br,'07:40','17:48',bid);
  IF (r->>'amount')::numeric<>92 OR r->>'booking_id'<>bid THEN RAISE EXCEPTION 'Edited attendance pay wrong: %',r; END IF;
  m:=NULL; BEGIN PERFORM public.payroll_save_casual_work('__perm_casual__','2026-12-20',br,'09:00','17:00'); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'An approved booking already exists on this date' THEN RAISE EXCEPTION 'Duplicate booking: %',m; END IF;
  m:=NULL; BEGIN PERFORM public.payroll_save_casual_work('__perm_casual__','2026-12-19',br,'14:18','14:16'); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Clock-out must be after clock-in' THEN RAISE EXCEPTION 'Reversed times: %',m; END IF;
  PERFORM public.payroll_remove_casual_work('__perm_casual__',bid);
  RESET ROLE;
  IF EXISTS(SELECT 1 FROM attendance WHERE employee_id='__perm_casual__') OR EXISTS(SELECT 1 FROM slot_bookings_new WHERE id=bid AND status='approved') THEN RAISE EXCEPTION 'Attendance was not removed'; END IF;

  -- Ordinary leave can be approved, edited and deleted; casual hourly leave is only written by its payroll form, with a clear reason.
  SET LOCAL ROLE authenticated;
  UPDATE public.leave_requests SET status='Approved' WHERE id=lid; IF NOT FOUND THEN RAISE EXCEPTION 'Leave not approved'; END IF;
  UPDATE public.leave_requests SET reason='Edited' WHERE id=lid; IF NOT FOUND THEN RAISE EXCEPTION 'Leave not edited'; END IF;
  DELETE FROM public.leave_requests WHERE id=lid; IF NOT FOUND THEN RAISE EXCEPTION 'Leave not deleted'; END IF;
  m:=NULL; BEGIN UPDATE public.leave_requests SET reason='Edited' WHERE id=hid; EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS NULL OR m NOT LIKE '%not eligible for leave requests%' THEN RAISE EXCEPTION 'Direct hourly leave edit: %',m; END IF;

  -- Holiday correction: preview, refuse a stale approval, then apply.
  r:=public.payroll_holiday_recount_preview();
  m:=NULL; BEGIN PERFORM public.payroll_holiday_recount_apply('stale'); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS NULL OR m NOT LIKE '%changed%' THEN RAISE EXCEPTION 'Stale holiday approval: %',m; END IF;
  PERFORM public.payroll_holiday_recount_apply(r->>'fingerprint');

  -- Confirmed payroll stays locked.
  bid:=public.payroll_save_casual_work('__perm_casual__','2026-12-20',br,'07:40','17:48')->>'booking_id';
  rid:=public.payroll_open_run('2026-12','main');
  RESET ROLE;
  PERFORM set_config('app.payroll_action','on',true);
  INSERT INTO payroll_records(id,employee_id,year,month,payroll_data,salary_paid,is_locked,run_id) VALUES('__perm_rec__','__perm_casual__',2026,'2026-12','{}',false,true,rid);
  PERFORM set_config('app.payroll_action','off',true);
  SET LOCAL ROLE authenticated;
  m:=NULL; BEGIN PERFORM public.payroll_save_casual_work('__perm_casual__','2026-12-20',br,'08:00','17:48',bid); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS NULL OR m NOT LIKE 'Confirmed payroll%' THEN RAISE EXCEPTION 'Confirmed payroll save: %',m; END IF;
  m:=NULL; BEGIN PERFORM public.payroll_remove_casual_work('__perm_casual__',bid); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS NULL OR m NOT LIKE 'Confirmed payroll%' THEN RAISE EXCEPTION 'Confirmed payroll removal: %',m; END IF;
  m:=NULL; BEGIN UPDATE public.leave_requests SET reason='Too late' WHERE id=hid; EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Confirmed hourly leave requires an adjustment' THEN RAISE EXCEPTION 'Confirmed hourly leave: %',m; END IF;

  -- A signed-in person who is not a payroll administrator is refused everywhere.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000098','email','nobody@example.invalid','role','authenticated')::text,true);
  m:=NULL; BEGIN PERFORM public.payroll_save_casual_work('__perm_casual__','2026-12-19',br,'09:00','17:00'); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Payroll administrator required' THEN RAISE EXCEPTION 'Non-administrator save: %',m; END IF;
  m:=NULL; BEGIN PERFORM public.payroll_remove_casual_work('__perm_casual__',bid); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Payroll administrator required' THEN RAISE EXCEPTION 'Non-administrator removal: %',m; END IF;
  m:=NULL; BEGIN PERFORM public.payroll_holiday_recount_preview(); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Payroll administrator required' THEN RAISE EXCEPTION 'Non-administrator preview: %',m; END IF;
  m:=NULL; BEGIN PERFORM public.payroll_holiday_recount_apply('x'); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Payroll administrator required' THEN RAISE EXCEPTION 'Non-administrator apply: %',m; END IF;
  RESET ROLE;

  SET LOCAL ROLE anon;
  m:=NULL; BEGIN PERFORM public.payroll_save_casual_work('__perm_casual__','2026-12-19',br,'09:00','17:00'); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS NULL OR m NOT LIKE 'permission denied%' THEN RAISE EXCEPTION 'Visitor save: %',m; END IF;
  RESET ROLE;
  RAISE EXCEPTION USING ERRCODE='Z0002',MESSAGE='rollback';
 EXCEPTION WHEN SQLSTATE 'Z0002' THEN NULL;
 END;
END $$;
