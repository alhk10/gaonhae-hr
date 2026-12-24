BEGIN;
DO $$
DECLARE e text:='__casual_benefit_test__'; email text; bal jsonb; leave_id integer; rid uuid; blocked boolean:=false; cpf jsonb;
BEGIN
 INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days)
 VALUES(e,'CASUAL TEST','CASUAL','ROLLBACK-ONLY','1990-01-01','Citizen','Casual',2000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]);
 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);
 PERFORM payroll_save_casual_pay(e,'2026-01-01','{"basis":"monthly","salary":2000,"weekly_hours":20,"full_time_weekly_hours":44,"full_time_day_hours":8,"comparison_leave_days":8,"contract_leave_days":0,"basic_hourly_rate":23.076923,"gross_hourly_rate":23.076923,"comparison_reviewed":true}');
 IF payroll_internal.pay_basis(e,'2025-12')<>'slot' OR payroll_internal.pay_basis(e,'2026-12')<>'monthly' THEN RAISE EXCEPTION 'Dated casual basis failed'; END IF;
 IF payroll_internal.salary_amount(e,'2026-12')<>2000 THEN RAISE EXCEPTION 'Monthly salary failed'; END IF;
 bal:=payroll_internal.leave_balance(e,'2026-12');
 IF (bal->>'entitlement')::numeric<>29.09 THEN RAISE EXCEPTION 'Hourly annual leave failed: %',bal; END IF;
 leave_id:=payroll_add_casual_leave(e,'Annual Leave','2026-12-02','2026-12-02','Rollback only',4);
 IF NOT EXISTS(SELECT 1 FROM leave_requests l WHERE l.id=leave_id AND leave_hours=4 AND payroll_leave_amount=0) THEN RAISE EXCEPTION 'Monthly paid leave failed'; END IF;
 PERFORM payroll_add_casual_leave(e,'Unpaid Leave','2026-12-03','2026-12-03','Rollback only',4);
 IF payroll_internal.no_pay_amount(e,'2026-12','2026-12')<>86.96 THEN RAISE EXCEPTION 'Casual monthly no-pay failed'; END IF;
 BEGIN PERFORM payroll_encash_leave(e,'2026-12',40,23.076923,'Rollback only',true); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Excess encashment accepted'; END IF;
 rid:=payroll_encash_leave(e,'2026-12',4,23.076923,'Rollback only',true);
 bal:=payroll_internal.leave_balance(e,'2026-12');
 IF (bal->>'reserved')::numeric<>4 THEN RAISE EXCEPTION 'Reservation failed'; END IF;
 PERFORM payroll_save_cpf_year(e,2026,24000,0);
 cpf:=payroll_internal.cpf_wages(e,'2026-12',2000,80);
 IF (cpf->>'employeeCPF')::numeric<>416 THEN RAISE EXCEPTION 'AW CPF failed'; END IF;
 PERFORM payroll_cancel_encashment(rid);
 bal:=payroll_internal.leave_balance(e,'2026-12');
 IF (bal->>'reserved')::numeric<>0 THEN RAISE EXCEPTION 'Cancellation failed'; END IF;
END $$;
ROLLBACK;

BEGIN;
DO $$
DECLARE e text:='__casual_lifecycle_test__'; email text; r uuid:=gen_random_uuid(); srun uuid:=gen_random_uuid(); enc uuid; b jsonb; row jsonb; sources jsonb; cpf jsonb; empcpf numeric; ercpf numeric;
BEGIN
 INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days) VALUES(e,'CASUAL LIFE TEST','CASUAL','ROLLBACK-LIFE','1990-01-01','Citizen','Casual',2000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]);
 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);
 PERFORM payroll_save_casual_pay(e,'2026-01-01','{"basis":"monthly","salary":2000,"weekly_hours":20,"full_time_weekly_hours":44,"full_time_day_hours":8,"comparison_leave_days":8,"basic_hourly_rate":23.076923,"gross_hourly_rate":23.076923,"comparison_reviewed":true}');
 PERFORM payroll_save_settings(e,'2026-11',ARRAY[1,2,3,4,5],true,true);
 PERFORM payroll_save_cpf_year(e,2026,24000,0);
 INSERT INTO payroll_runs(id,period,kind,cutoff,payment_date) VALUES(r,'2026-11','main','2026-11-30','2026-12-02');
 enc:=payroll_encash_leave(e,'2026-11',4,23.076923,'Rollback test',true);
 sources:=jsonb_build_array(jsonb_build_object('source_type','salary','source_id','2026-11','earning_month','2026-11','amount',2000),jsonb_build_object('source_type','deductions','source_id','2026-11','earning_month','2026-11','amount',0),jsonb_build_object('source_type','encashment','source_id',enc,'earning_month','2026-11','amount',92.31));
 cpf:=payroll_internal.cpf_wages(e,'2026-11',2000,92.31); empcpf:=(cpf->>'employeeCPF')::numeric; ercpf:=(cpf->>'employerCPF')::numeric;
 row:=jsonb_build_object('employeeId',e,'type','Casual','errors','[]'::jsonb,'grossSalary',2092.31,'leaveRecovery',0,'employeeCPF',empcpf,'employerCPF',ercpf,'totalCPF',empcpf+ercpf,'totalDeductions',0,'approvedClaims',0,'netSalary',2092.31-empcpf,'ordinaryWages',2000,'additionalWages',92.31,'encashmentAmount',92.31,'baseSalary',2000,'sources',sources);
 b:=payroll_run_bundle(r); PERFORM payroll_confirm_run(r,b->>'fingerprint',jsonb_build_array(row));
 PERFORM payroll_run_action(r,'salary',e,'ROLLBACK-ONLY','2026-12-24');
 IF NOT EXISTS(SELECT 1 FROM leave_encashment_records WHERE id=enc AND payroll_month='2026-11') THEN RAISE EXCEPTION 'Encashment not settled'; END IF;
 INSERT INTO payroll_runs(id,period,kind,cutoff,payment_date) VALUES(srun,'2026-11','supplement','2026-11-30','2026-12-07');
 enc:=payroll_encash_leave(e,'2026-11',2,23.076923,'Rollback supplement',true);
 cpf:=payroll_internal.cpf_wages(e,'2026-11',2000,138.46);
 sources:=jsonb_build_array(jsonb_build_object('source_type','encashment','source_id',enc,'earning_month','2026-11','amount',46.15));
 row:=row||jsonb_build_object('grossSalary',46.15,'encashmentAmount',46.15,'additionalWages',46.15,'employeeCPF',(cpf->>'employeeCPF')::numeric-empcpf,'employerCPF',(cpf->>'employerCPF')::numeric-ercpf,'totalCPF',(cpf->>'employeeCPF')::numeric-empcpf+(cpf->>'employerCPF')::numeric-ercpf,'netSalary',46.15-((cpf->>'employeeCPF')::numeric-empcpf),'sources',sources);
 b:=payroll_run_bundle(srun); PERFORM payroll_confirm_run(srun,b->>'fingerprint',jsonb_build_array(row));
 IF (SELECT count(*) FROM payroll_source_allocations WHERE employee_id=e AND source_type='salary')<>1 THEN RAISE EXCEPTION 'Monthly salary paid twice'; END IF;
END $$;
ROLLBACK;

BEGIN;
DO $$
DECLARE e text:='__full_encash_guard_test__'; c text:='__casual_restriction_test__'; j text:='__casual_new_joiner_test__'; email text; bal jsonb; qty numeric; rid uuid; blocked boolean:=false;
BEGIN
 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);
 INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days)
 VALUES(e,'FULL ENCASH TEST','FULL','ROLLBACK-FULL','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]),
 (c,'CASUAL RESTRICTION TEST','CASUAL','ROLLBACK-RESTRICTION','1990-01-01','Citizen','Casual',2000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]),
 (j,'CASUAL NEW TEST','CASUAL','ROLLBACK-NEW','1990-01-01','Citizen','Casual',2000,'2026-10-02','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]);
 bal:=payroll_internal.leave_balance(e,'2026-12');qty:=(bal->>'available')::numeric;
 rid:=payroll_encash_leave(e,'2026-12',qty,150,'Rollback test',true);
 BEGIN PERFORM payroll_add_leave(e,'Annual Leave','2026-12-02','2026-12-02','Already encashed'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Encashed full-time leave could be taken again'; END IF;
 PERFORM payroll_cancel_encashment(rid);
 PERFORM payroll_save_casual_pay(c,'2026-01-01','{"basis":"slot","weekly_hours":32,"full_time_weekly_hours":44,"full_time_day_hours":8,"comparison_leave_days":8,"basic_hourly_rate":20,"gross_hourly_rate":20,"comparison_reviewed":true}');
 blocked:=false; BEGIN PERFORM payroll_encash_leave(c,'2026-12',1,20,'Restricted schedule',true); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'Restricted in-service encashment accepted'; END IF;
 PERFORM payroll_save_casual_pay(j,'2026-10-02','{"basis":"slot","weekly_hours":20,"full_time_weekly_hours":44,"full_time_day_hours":8,"comparison_leave_days":7,"basic_hourly_rate":20,"gross_hourly_rate":20,"comparison_reviewed":true}');
 bal:=payroll_internal.leave_balance(j,'2026-12');IF (bal->>'entitlement')::numeric<>0 THEN RAISE EXCEPTION 'Three-month leave eligibility failed'; END IF;
END $$;
ROLLBACK;
