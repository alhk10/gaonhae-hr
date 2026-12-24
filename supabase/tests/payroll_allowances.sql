-- Financial assertions run inside a rollback-only subtransaction.
DO $$
DECLARE email text; e text:='__payroll_allowance_test__'; rid uuid; b jsonb; oldfp text; r jsonb; cpf jsonb; gross numeric; lid integer; blocked boolean;
BEGIN
 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 IF email IS NULL THEN RAISE EXCEPTION 'No test administrator available'; END IF;
 BEGIN
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);
 INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days) VALUES(e,'ALLOWANCE TEST','ALLOWANCE','ALLOWANCE-ROLLBACK','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]);
 INSERT INTO employee_allowance_changes(employee_id,name,amount,scope,effective_month,baseline) VALUES(e,'Transport',50,'recurring','1900-01',true);
 PERFORM payroll_save_allowance(e,'2026-12','Meal',25,'month');
 IF payroll_internal.allowance_total(e,'2026-12')<>75 OR payroll_internal.allowance_total(e,'2027-01')<>75 THEN RAISE EXCEPTION 'Previous-month allowance carry-forward failed'; END IF;
 PERFORM payroll_save_allowance(e,'2026-12','Remote',100,'recurring');
 IF payroll_internal.allowance_total(e,'2026-11')<>50 OR payroll_internal.allowance_total(e,'2027-01')<>175 THEN RAISE EXCEPTION 'Combined carried allowance total failed'; END IF;
 INSERT INTO payroll_monthly_overrides(employee_id,year,month,allowances) VALUES(e,2026,'2026-12','[{"name":"Transport","amount":40}]');
 IF payroll_internal.allowance_total(e,'2026-12')<>165 THEN RAISE EXCEPTION 'Existing monthly override was lost or duplicated'; END IF;
 PERFORM payroll_save_allowance(e,'2026-12','Meal',30,'month','update');
 IF payroll_internal.allowance_total(e,'2026-12')<>170 THEN RAISE EXCEPTION 'Repeated edit order failed'; END IF;
 blocked:=false; BEGIN PERFORM payroll_save_allowance(e,'2026-12',' meal ',20,'month'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%already exists%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Duplicate allowance accepted'; END IF;
 blocked:=false; BEGIN PERFORM payroll_save_allowance(e,'2026-12','Bad',1.123,'month'); EXCEPTION WHEN OTHERS THEN blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Fractional cent accepted'; END IF;
 PERFORM payroll_save_allowance(e,'2027-01','Remote',0,'recurring','stop');
 IF payroll_internal.allowance_total(e,'2027-01')<>70 OR payroll_internal.allowance_total(e,'2026-12')<>170 THEN RAISE EXCEPTION 'Stop changed earlier month or failed to carry other items'; END IF;
 PERFORM payroll_replace_month_allowances(e,'2026-12','[{"name":"Meal","amount":20},{"name":"Remote","amount":100}]');
 IF payroll_internal.allowance_total(e,'2026-12')<>120 OR payroll_internal.allowance_total(e,'2027-01')<>20 THEN RAISE EXCEPTION 'Month replacement did not carry forward with later removals'; END IF;
 PERFORM payroll_save_settings(e,'2026-11',ARRAY[1,2,3,4,5],true,true,3000);
 INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status) VALUES(e,'Unpaid Leave','2026-11-02','2026-11-02',1,'Rollback only','Approved') RETURNING id INTO lid;
 IF payroll_internal.no_pay_amount(e,'2026-11','2026-12')<>145.24 THEN RAISE EXCEPTION 'Original-month allowance calculation failed'; END IF;
 DELETE FROM leave_requests WHERE id=lid;
 PERFORM payroll_save_settings(e,'2026-12',ARRAY[1,2,3,4,5],true,true,3000);
 rid:=payroll_open_run('2026-12','main'); b:=payroll_run_bundle(rid); oldfp:=b->>'fingerprint';
 PERFORM payroll_save_allowance(e,'2026-12','Meal',21,'month','update');
 b:=payroll_run_bundle(rid); IF b->>'fingerprint'=oldfp THEN RAISE EXCEPTION 'Allowance changes did not invalidate review'; END IF;
 gross:=payroll_internal.salary_amount(e,'2026-12'); IF gross<>3121 THEN RAISE EXCEPTION 'Salary did not use resolved allowances'; END IF;
 cpf:=payroll_internal.cpf_amount(e,'2026-12',gross);
 r:=jsonb_build_object('employeeId',e,'reviewFingerprint',repeat('a',64),'name','ALLOWANCE TEST','type','Full-Time','grossSalary',gross,'baseSalary',3000,'leaveRecovery',0,'encashmentAmount',0,'additionalWages',0,'employeeCPF',cpf->'employeeCPF','employerCPF',cpf->'employerCPF','totalCPF',(cpf->>'employeeCPF')::numeric+(cpf->>'employerCPF')::numeric,'totalDeductions',0,'approvedClaims',0,'netSalary',gross-(cpf->>'employeeCPF')::numeric,'ordinaryWages',gross,'errors','[]'::jsonb,'sources',jsonb_build_array(jsonb_build_object('source_type','salary','source_id','2026-12','earning_month','2026-12','amount',gross),jsonb_build_object('source_type','deductions','source_id','2026-12','earning_month','2026-12','amount',0)));
 blocked:=false; BEGIN PERFORM payroll_save_review(rid,e,repeat('a',64));PERFORM payroll_confirm_run(rid,oldfp,jsonb_build_array(r)); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%inputs changed%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Stale confirmation accepted'; END IF;
 PERFORM payroll_save_review(rid,e,repeat('a',64));PERFORM payroll_confirm_run(rid,b->>'fingerprint',jsonb_build_array(r));
 blocked:=false; BEGIN PERFORM payroll_save_allowance(e,'2026-12','Extra',10,'month'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%confirmed payroll%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Confirmed payroll edited'; END IF;
 blocked:=false; BEGIN PERFORM payroll_save_allowance(e,'2026-11','Extra',10,'recurring'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%confirmed payroll%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Recurring change crossed confirmed payroll'; END IF;
 PERFORM set_config('request.jwt.claims','{}',true);
 blocked:=false; BEGIN PERFORM payroll_save_allowance(e,'2027-01','Extra',10,'month'); EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%administrator required%' THEN RAISE; END IF; blocked:=true; END; IF NOT blocked THEN RAISE EXCEPTION 'Unsigned save accepted'; END IF;
 IF has_function_privilege('anon','public.payroll_save_allowance(text,text,text,numeric,text,text)','EXECUTE') OR has_function_privilege('anon','public.payroll_allowance_items(text[],text)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous allowance access granted'; END IF;
 RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='Allowance tests passed; rollback';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;