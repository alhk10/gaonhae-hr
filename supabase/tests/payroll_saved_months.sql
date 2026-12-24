BEGIN;
DO $$
DECLARE email text; paid text:='__saved_paid__'; missing text:='__saved_missing__'; blank text:='__saved_blank__'; main uuid; supp uuid; b jsonb; m jsonb; y jsonb; base jsonb; row jsonb; cid integer; blocked text; saved jsonb;
BEGIN
SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);
INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days,email)
 SELECT x,upper(x),'SAVED',x,'1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST','123',ARRAY[1,2,3,4,5],x||'@example.invalid' FROM unnest(ARRAY[paid,missing,blank]) x;
PERFORM set_config('app.payroll_action','on',true);
-- Records from before payroll runs can no longer be inserted directly, so detach them from a temporary run.
main:=gen_random_uuid();INSERT INTO payroll_runs(id,period,kind,cutoff,payment_date) VALUES(main,'2025-09','supplement','2025-09-30','2025-10-07');
INSERT INTO payroll_records(id,employee_id,month,year,status,salary_paid,salary_paid_at,salary_paid_by,run_id,payroll_data) VALUES
 (paid||'r',paid,'October 2025',2025,'draft',true,'2025-11-02T02:00:00Z','payer@example.invalid',main,'{"employeeType":"Full-Time","baseSalary":3000,"grossSalary":3000,"netSalary":2400,"employeeCPF":600,"employerCPF":510,"totalCPF":1110,"approvedClaims":0,"totalAllowances":0,"totalDeductions":0,"allowances":[],"deductions":[]}'),
 (blank||'r',blank,'October 2025',2025,'draft',true,'2025-11-02T02:00:00Z','payer@example.invalid',main,'{}'),
 (blank||'w',blank,'10',2025,'draft',false,NULL,NULL,main,'{"netPay":2300,"grossPay":2900,"cpfEmployee":600}');
UPDATE payroll_records SET run_id=NULL WHERE run_id=main;DELETE FROM payroll_runs WHERE id=main;
PERFORM set_config('app.payroll_action','off',true);
SELECT to_jsonb(p) INTO saved FROM payroll_records p WHERE id=paid||'r';
INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,status,reason) VALUES(paid,'Medical Leave','2025-10-06','2025-10-06',1,'Approved','Rollback only');

-- A past month reads without opening a payroll.
m:=payroll_saved_month('2025-10');
IF EXISTS(SELECT 1 FROM payroll_runs WHERE period='2025-10') THEN RAISE EXCEPTION 'Reading a month opened payroll'; END IF;
IF (SELECT count(*) FROM jsonb_array_elements(m->'records') r WHERE r->>'employee_id' IN(paid,blank,missing))<>2 THEN RAISE EXCEPTION 'Saved records wrong'; END IF;
IF (SELECT r->'fallback_data'->>'netPay' FROM jsonb_array_elements(m->'records') r WHERE r->>'employee_id'=blank) IS DISTINCT FROM '2300' THEN RAISE EXCEPTION 'Working record fallback missing'; END IF;
IF (SELECT r->>'salary_paid_by' FROM jsonb_array_elements(m->'records') r WHERE r->>'employee_id'=paid)<>'payer@example.invalid' THEN RAISE EXCEPTION 'Payment recorder missing'; END IF;
IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m->'unrecorded') u WHERE u->>'id'=missing) OR EXISTS(SELECT 1 FROM jsonb_array_elements(m->'unrecorded') u WHERE u->>'id' IN(paid,blank)) THEN RAISE EXCEPTION 'Missing staff list wrong'; END IF;
IF (SELECT count(*) FROM jsonb_array_elements(m->'leave') l WHERE l->>'employee_id'=paid)<>1 THEN RAISE EXCEPTION 'Leave dates missing'; END IF;
y:=payroll_saved_year(2025);
IF (SELECT count(*) FROM jsonb_array_elements(y->'records') r WHERE r->>'employee_id' IN(paid,blank))<>2 OR (y->'unrecorded'->>'2025-10') IS NULL THEN RAISE EXCEPTION 'Year overview wrong'; END IF;

-- An empty main payroll cannot pay a paid employee again, and does not block a supplement.
base:=jsonb_build_object('reviewFingerprint',repeat('a',64),'type','Full-Time','grossSalary',3000,'baseSalary',3000,'leaveRecovery',0,'encashmentAmount',0,'additionalWages',0,'employeeCPF',600,'employerCPF',510,'totalCPF',1110,'totalDeductions',0,'approvedClaims',0,'netSalary',2400,'ordinaryWages',3000,'errors','[]'::jsonb,'sources',jsonb_build_array(jsonb_build_object('source_type','salary','source_id','2025-10','earning_month','2025-10','amount',3000),jsonb_build_object('source_type','deductions','source_id','2025-10','earning_month','2025-10','amount',0)));
main:=payroll_open_run('2025-10','main');
INSERT INTO claims(employee_id,type,amount,description,status,submitted_date) VALUES(paid,'Medical',25,'Rollback only','Approved','2025-10-05T01:00:00Z') RETURNING id INTO cid;
supp:=payroll_open_run('2025-10','supplement');
row:=base||jsonb_build_object('employeeId',paid,'grossSalary',0,'employeeCPF',0,'employerCPF',0,'totalCPF',0,'approvedClaims',25,'netSalary',25,'sources',jsonb_build_array(jsonb_build_object('source_type','claim','source_id',cid::text,'earning_month','2025-10','amount',25)));
PERFORM payroll_save_review(supp,paid,repeat('a',64));b:=payroll_run_bundle(supp);PERFORM payroll_confirm_run(supp,b->>'fingerprint',jsonb_build_array(row));
PERFORM payroll_run_action(supp,'salary',paid,'TEST-SUPPLEMENT','2025-11-05');
PERFORM payroll_save_review(main,paid,repeat('a',64));b:=payroll_run_bundle(main);blocked:='';
BEGIN PERFORM payroll_confirm_run(main,b->>'fingerprint',jsonb_build_array(base||jsonb_build_object('employeeId',paid)));EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM;END;
IF blocked NOT LIKE '%already has a saved payment%' THEN RAISE EXCEPTION 'Paid employee not refused: %',blocked; END IF;
-- Once the main payroll is being worked on, it blocks supplements again.
INSERT INTO claims(employee_id,type,amount,description,status,submitted_date) VALUES(blank,'Medical',25,'Rollback only','Approved','2025-10-06T01:00:00Z');
PERFORM payroll_run_action(supp,'close','','TEST-CLOSE','2025-11-05');
supp:=payroll_open_run('2025-10','supplement');PERFORM payroll_save_review(supp,blank,repeat('a',64));b:=payroll_run_bundle(supp);blocked:='';
BEGIN PERFORM payroll_confirm_run(supp,b->>'fingerprint',jsonb_build_array(row||jsonb_build_object('employeeId',blank)));EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM;END;
IF blocked NOT LIKE '%Lock the main payroll%' THEN RAISE EXCEPTION 'Active main payroll ignored: %',blocked; END IF;
PERFORM payroll_save_review(main,paid,NULL);

-- A left-out employee is processed and paid once; saved records stay untouched.
PERFORM payroll_save_settings(missing,'2025-10',ARRAY[1,2,3,4,5],true,true,3000);
PERFORM payroll_save_review(main,missing,repeat('a',64));b:=payroll_run_bundle(main);PERFORM payroll_confirm_run(main,b->>'fingerprint',jsonb_build_array(base||jsonb_build_object('employeeId',missing)));
PERFORM payroll_run_action(main,'salary',missing,'PAST-PAYMENT','2025-11-02');PERFORM payroll_run_action(main,'salary',missing,'RETRY','2025-11-02');
IF (SELECT count(*) FROM payroll_payment_entries WHERE run_id=main AND employee_id=missing)<>1 THEN RAISE EXCEPTION 'Past payment repeated'; END IF;
m:=payroll_saved_month('2025-10');
IF EXISTS(SELECT 1 FROM jsonb_array_elements(m->'unrecorded') u WHERE u->>'id'=missing) THEN RAISE EXCEPTION 'Processed employee still listed as missing'; END IF;
IF (SELECT to_jsonb(p) FROM payroll_records p WHERE id=paid||'r') IS DISTINCT FROM saved THEN RAISE EXCEPTION 'Saved record changed'; END IF;

-- Signed-in administrators only.
SET LOCAL ROLE authenticated;
PERFORM payroll_saved_month('2025-10');PERFORM payroll_saved_year(2025);
PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000098','email',paid||'@example.invalid','role','authenticated')::text,true);
blocked:='';BEGIN PERFORM payroll_saved_month('2025-10');EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM;END;IF blocked NOT LIKE '%administrator%' THEN RAISE EXCEPTION 'Month exposed to staff: %',blocked; END IF;
blocked:='';BEGIN PERFORM payroll_saved_year(2025);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM;END;IF blocked NOT LIKE '%administrator%' THEN RAISE EXCEPTION 'Year exposed to staff: %',blocked; END IF;
RESET ROLE;SET LOCAL ROLE anon;
blocked:='';BEGIN PERFORM payroll_saved_month('2025-10');EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM;END;IF blocked NOT LIKE '%permission denied%' THEN RAISE EXCEPTION 'Month exposed without sign-in: %',blocked; END IF;
blocked:='';BEGIN PERFORM payroll_internal.unrecorded_staff('2025-10');EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM;END;IF blocked NOT LIKE '%permission denied%' THEN RAISE EXCEPTION 'Internal list exposed: %',blocked; END IF;
RESET ROLE;
END $$;
ROLLBACK;
