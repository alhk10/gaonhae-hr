BEGIN;
DO $$
DECLARE e text:='__payroll_calculation_test__'; blocked boolean:=false; result jsonb; email text; leave_id integer;
BEGIN
 INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days) VALUES(e,'CALCULATION TEST','CALCULATION','ROLLBACK-ONLY','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST BANK','TEST ACCOUNT',ARRAY[1,2,3,4,5]);
 INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status) VALUES(e,'Unpaid Leave','2026-11-03','2026-11-03',1,'Rollback only','Approved');
 INSERT INTO payroll_monthly_overrides(employee_id,year,month,base_salary) VALUES(e,2026,'2026-11',3000);
 IF payroll_internal.no_pay_amount(e,'2026-11','2026-12')<>142.86 THEN RAISE EXCEPTION 'Standard working week was not carried into the original month';END IF;
 UPDATE payroll_monthly_overrides SET working_days=ARRAY[2,3,4,5,6] WHERE employee_id=e AND month='2026-11';
 IF payroll_internal.no_pay_amount(e,'2026-11','2026-12')<>150.00 THEN RAISE EXCEPTION 'Dated original-month working week was not retained';END IF;
 blocked:=false;BEGIN INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status) VALUES(e,'NOT CONFIGURED','2026-11-03','2026-11-03',1,'Rollback only','Approved');EXCEPTION WHEN OTHERS THEN blocked:=true;END;IF NOT blocked THEN RAISE EXCEPTION 'Unknown leave type accepted';END IF;
 result:=payroll_internal.cpf_amount(e,'2026-12',9000);
 IF (result->>'employeeCPF')::numeric<>1600 OR (result->>'employerCPF')::numeric<>1360 THEN RAISE EXCEPTION '2026 CPF ceiling incorrect';END IF;
 result:=payroll_internal.cpf_amount(e,'2026-12',2750.49);
 IF (result->>'employeeCPF')::numeric<>550 OR (result->>'employerCPF')::numeric<>468 THEN RAISE EXCEPTION 'CPF rounding incorrect';END IF;
 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);
 PERFORM payroll_save_settings(e,'2026-12',ARRAY[1,2,3,4,5],true,true,3000);
 leave_id:=payroll_add_leave(e,'Unpaid Leave','2026-12-02','2026-12-02','Missing leave entered from payroll');
 IF NOT EXISTS(SELECT 1 FROM leave_requests WHERE id=leave_id AND employee_id=e AND status='Approved' AND days_requested=1 AND reviewed_by=email) THEN RAISE EXCEPTION 'Audited payroll leave entry failed';END IF;
 blocked:=false;BEGIN PERFORM payroll_add_leave(e,'Unpaid Leave','2026-12-02','2026-12-02','Overlap test');EXCEPTION WHEN OTHERS THEN blocked:=true;END;IF NOT blocked THEN RAISE EXCEPTION 'Overlapping leave accepted';END IF;

END $$;
ROLLBACK;
