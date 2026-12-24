-- All test data and audit writes roll back in a nested subtransaction.
DO $$
DECLARE email text; e text:='__payroll_employment_test__'; rid uuid; b jsonb; r jsonb; blocked boolean; lid integer;
BEGIN
 BEGIN
  SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
  IF email IS NULL THEN RAISE EXCEPTION 'No test administrator available'; END IF;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);
  INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days) VALUES(e,'PAYROLL EMPLOYMENT TEST','PAYROLL','EMPLOYMENT-ROLLBACK','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]);
  IF payroll_internal.salary_effective_month('2026-12-23')<>'2027-01' OR payroll_internal.salary_effective_month('2027-01-01')<>'2027-01' THEN RAISE EXCEPTION 'Effective month rule failed'; END IF;
  PERFORM payroll_update_monthly_salary(e,3500,'2026-12-23');
  IF payroll_internal.salary_amount(e,'2026-12')<>3000 OR payroll_internal.salary_amount(e,'2027-01')<>3500 OR payroll_internal.salary_amount(e,'2027-02')<>3500 THEN RAISE EXCEPTION 'Dated salary selection failed'; END IF;
  IF (SELECT base_salary FROM employees WHERE id=e)<>3000 THEN RAISE EXCEPTION 'Historical baseline overwritten'; END IF;
  blocked:=false; BEGIN PERFORM payroll_update_monthly_salary(e,3600,'2027-01-01'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%already exists%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Duplicate salary effective month accepted'; END IF;
  PERFORM payroll_update_monthly_salary(e,4200,'2026-11-01');
  PERFORM payroll_save_settings(e,'2026-12',ARRAY[1,2,3,4,5],true,true,3000);
  PERFORM payroll_save_settings(e,'2026-11',ARRAY[1,2,3,4,5],true,true,NULL);
  IF payroll_internal.salary_amount(e,'2026-12')<>3000 THEN RAISE EXCEPTION 'Monthly override lost precedence'; END IF;
  INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status) VALUES(e,'Unpaid Leave','2026-11-02','2026-11-02',1,'Rollback test','Approved') RETURNING id INTO lid;
  IF payroll_internal.no_pay_amount(e,'2026-11','2026-12')<>200 THEN RAISE EXCEPTION 'Original month did not use dated salary'; END IF;
  DELETE FROM leave_requests WHERE id=lid;
  PERFORM payroll_set_resignation(e,'2026-11-13');
  IF payroll_internal.salary_amount(e,'2026-11')<>2000 THEN RAISE EXCEPTION 'Resignation working-day proration failed'; END IF;
 EXCEPTION WHEN OTHERS THEN
  -- A future salary change deliberately blocks resignation before its start date.
  IF SQLERRM NOT LIKE '%salary change starts after%' THEN RAISE; END IF;
 END;
 -- First subtransaction rolls back on the expected conflict; use a fresh employee
 -- to verify successful resignation, final-month visibility and protected payroll.
 BEGIN
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);
  INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days) VALUES(e,'PAYROLL EMPLOYMENT TEST','PAYROLL','EMPLOYMENT-ROLLBACK','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]);
  PERFORM payroll_set_resignation(e,'2026-11-13');
  IF payroll_internal.salary_amount(e,'2026-11')<>1428.57 THEN RAISE EXCEPTION 'Resignation working-day proration failed'; END IF;
  rid:=payroll_open_run('2026-12','main'); b:=payroll_run_bundle(rid);
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(b->'employees') x WHERE x->>'id'=e) THEN RAISE EXCEPTION 'Resigned staff included in later month'; END IF;
  PERFORM payroll_set_resignation(e,'2026-12-31');
  PERFORM payroll_save_settings(e,'2026-12',ARRAY[1,2,3,4,5],true,true,3000);
  b:=payroll_run_bundle(rid);
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(b->'employees') x WHERE x->>'id'=e) THEN RAISE EXCEPTION 'Final-month employee missing'; END IF;
  PERFORM payroll_update_monthly_salary(e,3500,'2026-12-01');
  IF payroll_run_bundle(rid)->>'fingerprint'=b->>'fingerprint' THEN RAISE EXCEPTION 'Salary history did not invalidate fingerprint'; END IF;
  b:=payroll_run_bundle(rid);
  r:=jsonb_build_object('employeeId',e,'reviewFingerprint',repeat('a',64),'name','PAYROLL EMPLOYMENT TEST','type','Full-Time','grossSalary',3000,'baseSalary',3000,'leaveRecovery',0,'encashmentAmount',0,'additionalWages',0,'employeeCPF',600,'employerCPF',510,'totalCPF',1110,'totalDeductions',0,'approvedClaims',0,'netSalary',2400,'ordinaryWages',3000,'errors','[]'::jsonb,'sources',jsonb_build_array(jsonb_build_object('source_type','salary','source_id','2026-12','earning_month','2026-12','amount',3000),jsonb_build_object('source_type','deductions','source_id','2026-12','earning_month','2026-12','amount',0)));
  PERFORM payroll_save_review(rid,e,repeat('a',64));PERFORM payroll_confirm_run(rid,b->>'fingerprint',jsonb_build_array(r));
  blocked:=false; BEGIN PERFORM payroll_set_resignation(e,'2026-12-24'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%confirmed payroll%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Locked resignation accepted'; END IF;
  blocked:=false; BEGIN PERFORM payroll_update_monthly_salary(e,3800,'2026-11-01'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%confirmed payroll%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Locked salary accepted'; END IF;
  PERFORM set_config('request.jwt.claims','{}',true);
  blocked:=false; BEGIN PERFORM payroll_set_resignation(e,'2026-12-24'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%administrator required%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Unsigned resignation accepted'; END IF;
  blocked:=false; BEGIN PERFORM payroll_update_monthly_salary(e,3800,'2026-11-01'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%administrator required%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Unsigned salary accepted'; END IF;
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='Employment tests passed; rollback';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;