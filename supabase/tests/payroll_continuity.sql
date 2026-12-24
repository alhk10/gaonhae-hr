-- Rollback-only checks for working-week/allowance continuity, casual work and approved holiday recounts.
DO $$
DECLARE email text; full_emp text:='__continuity_full_emp__'; casual text:='__continuity_casual__'; bid text; branch text; result jsonb; preview jsonb; cfg slot_booking_pricing_config; dn text; st time; en time; lid integer; blocked boolean; rid uuid;
BEGIN
 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 IF email IS NULL THEN RAISE EXCEPTION 'No test administrator available'; END IF;
 BEGIN
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000098','email',email,'role','authenticated')::text,true);
  INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days) VALUES
   (full_emp,'CONTINUITY FULL','CONTINUITY','CONTINUITY-ROLLBACK','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]),
   (casual,'CONTINUITY CASUAL','CONTINUITY','CONTINUITY-CASUAL','1990-01-01','Citizen','Casual',NULL,'2025-01-01','TEST BANK','TEST ACCOUNT 2',NULL);
  INSERT INTO payroll_monthly_overrides(employee_id,year,month,working_days) VALUES(full_emp,2026,'2026-03',ARRAY[2,3,4,5,6]);
  IF payroll_internal.working_week(full_emp,'2026-04')<>ARRAY[2,3,4,5,6] THEN RAISE EXCEPTION 'Working week did not carry forward'; END IF;
  INSERT INTO payroll_monthly_overrides(employee_id,year,month,working_days) VALUES(full_emp,2026,'2026-05',ARRAY[1,2,3,4,5]);
  IF payroll_internal.working_week(full_emp,'2026-06')<>ARRAY[1,2,3,4,5] THEN RAISE EXCEPTION 'Changed working week did not apply onward'; END IF;
  INSERT INTO payroll_monthly_overrides(employee_id,year,month,base_salary) VALUES(full_emp,2026,'2026-04',3000);
  INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status) VALUES(full_emp,'Unpaid Leave','2026-04-02','2026-04-02',1,'Rollback only','Approved') RETURNING id INTO lid;
  IF payroll_internal.no_pay_amount(full_emp,'2026-04','2026-12')<>136.36 THEN RAISE EXCEPTION 'Original-month carry-forward MOM calculation failed'; END IF;
  DELETE FROM leave_requests WHERE id=lid;

  PERFORM payroll_save_allowance(full_emp,'2026-12','One-off meal',25,'month');
  IF payroll_internal.allowance_total(full_emp,'2027-01')<>25 THEN RAISE EXCEPTION 'One-off allowance did not carry forward'; END IF;
  PERFORM payroll_save_allowance(full_emp,'2027-01','One-off meal',0,'recurring','stop');
  IF payroll_internal.allowance_total(full_emp,'2027-01')<>0 OR payroll_internal.allowance_total(full_emp,'2026-12')<>25 THEN RAISE EXCEPTION 'Allowance removal changed the wrong month'; END IF;
  PERFORM payroll_save_allowance(full_emp,'2027-02','One-off meal',30,'recurring','add');
  IF payroll_internal.allowance_total(full_emp,'2027-02')<>30 THEN RAISE EXCEPTION 'Allowance could not be re-added after removal'; END IF;

  SELECT id INTO branch FROM branches ORDER BY name LIMIT 1;
  SELECT * INTO cfg FROM slot_booking_pricing_config WHERE is_active AND effective_from<='2026-12-02' ORDER BY effective_from DESC LIMIT 1;
  dn:=(ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'])[extract(dow from '2026-12-02'::date)::integer+1];
  st:=(to_jsonb(cfg)->>(dn||'_start_time'))::time; en:=(to_jsonb(cfg)->>(dn||'_end_time'))::time;
  result:=payroll_save_casual_work(casual,'2026-12-02',branch,st,en);
  bid:=result->>'booking_id';
  IF (result->>'amount')::numeric<=0 OR NOT EXISTS(SELECT 1 FROM attendance WHERE employee_id=casual AND date='2026-12-02') THEN RAISE EXCEPTION 'Casual work was not saved and priced'; END IF;
  blocked:=false; BEGIN PERFORM payroll_save_casual_work(casual,'2026-12-02',branch,st,en); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%already exists%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Duplicate casual booking accepted'; END IF;
  blocked:=false; BEGIN PERFORM payroll_save_casual_work(casual,'2026-12-03',branch,'14:18','14:16'); EXCEPTION WHEN OTHERS THEN blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Reversed casual times accepted'; END IF;
  PERFORM payroll_remove_casual_work(casual,bid);
  IF EXISTS(SELECT 1 FROM attendance WHERE employee_id=casual AND date='2026-12-02') OR EXISTS(SELECT 1 FROM slot_bookings_new WHERE id=bid AND status='approved') THEN RAISE EXCEPTION 'Casual work removal was incomplete'; END IF;
  result:=payroll_save_casual_work(casual,'2026-12-02',branch,st,en); bid:=result->>'booking_id';
  rid:=payroll_open_run('2026-12','main');
  PERFORM set_config('app.payroll_action','on',true);
  INSERT INTO payroll_records(id,employee_id,year,month,payroll_data,salary_paid,is_locked,run_id) VALUES('__continuity_record__',casual,2026,'2026-12','{}',false,true,rid);
  PERFORM set_config('app.payroll_action','off',true);
  blocked:=false; BEGIN PERFORM payroll_remove_casual_work(casual,bid); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%Confirmed payroll%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Confirmed casual payroll was editable'; END IF;
  PERFORM set_config('app.payroll_action','on',true);
  DELETE FROM payroll_records WHERE run_id=rid AND employee_id=casual;
  PERFORM set_config('app.payroll_action','off',true);

  INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status) VALUES(full_emp,'Annual Leave','2026-04-02','2026-04-06',5,'Holiday rollback only','Approved') RETURNING id INTO lid;
  preview:=payroll_holiday_recount_preview();
  IF preview->>'fingerprint' IS NULL OR (SELECT (x->>'proposed_days')::integer FROM jsonb_array_elements(preview->'leave') x WHERE (x->>'id')::integer=lid)<>2 THEN RAISE EXCEPTION 'Holiday leave preview did not show the corrected count'; END IF;
  blocked:=false; BEGIN PERFORM payroll_holiday_recount_apply('stale'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%changed%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Stale holiday approval accepted'; END IF;
  PERFORM payroll_holiday_recount_apply(preview->>'fingerprint');
  IF (SELECT days_requested FROM leave_requests WHERE id=lid)<>2 OR NOT EXISTS(SELECT 1 FROM public_holidays WHERE country='Singapore' AND date='2026-04-03') OR EXISTS(SELECT 1 FROM public_holidays WHERE country='Singapore' AND date='2026-04-18') THEN RAISE EXCEPTION 'Approved holiday recount was not atomic'; END IF;
  PERFORM set_config('request.jwt.claims','{}',true);
  blocked:=false; BEGIN PERFORM payroll_save_casual_work(casual,'2026-12-04',branch,st,en); EXCEPTION WHEN OTHERS THEN blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Unsigned casual save accepted'; END IF;
  IF has_function_privilege('anon','public.payroll_save_casual_work(text,date,text,time,time,text)','EXECUTE') OR has_function_privilege('anon','public.payroll_holiday_recount_apply(text)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous payroll access granted'; END IF;
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='Payroll continuity tests passed; rollback';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;
