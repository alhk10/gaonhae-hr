ALTER FUNCTION payroll_internal.leave_week_ok(integer[]) SET search_path TO 'public';
-- Rollback-only checks for payroll card leave and Add Bulk Leave. Nothing is kept.
DO $$
DECLARE a text:='__leave_test_a__'; b text:='__leave_test_b__'; c text:='__leave_test_c__'; z text:='__leave_test_z__';
 email text; ent integer; msg text; lid integer; r jsonb; x jsonb;
BEGIN
 BEGIN
  INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account) VALUES
   (a,'LEAVE TEST A','A','ROLLBACK-A','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST','A'),
   (b,'LEAVE TEST B','B','ROLLBACK-B','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST','B'),
   (z,'LEAVE TEST Z','Z','ROLLBACK-Z','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST','Z'),
   (c,'LEAVE TEST C','C','ROLLBACK-C','1990-01-01','Citizen','Casual',10,'2025-01-01','TEST','C');
  UPDATE employees SET payroll_working_days=ARRAY[1,2,3,4,5] WHERE id IN (b,z);
  SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000099','email',email,'role','authenticated')::text,true);

  -- Payroll card: a missing working week is named, not hidden in a combined message.
  msg:=NULL; BEGIN PERFORM payroll_add_leave(a,'Annual Leave','2026-11-30','2026-12-01','Test'); EXCEPTION WHEN OTHERS THEN msg:=SQLERRM; END;
  IF msg IS DISTINCT FROM 'Set the working week for 11/2026, 12/2026 to count leave days' THEN RAISE EXCEPTION 'Missing week message wrong: %',msg; END IF;
  msg:=NULL; BEGIN PERFORM payroll_add_leave(a,'Annual Leave','2024-12-30','2024-12-31','Test',ARRAY[1,2,3,4,5]); EXCEPTION WHEN OTHERS THEN msg:=SQLERRM; END;
  IF msg NOT LIKE 'Leave starts before the joining date (01/01/2025)' THEN RAISE EXCEPTION 'Joining date message wrong: %',msg; END IF;
  msg:=NULL; BEGIN PERFORM payroll_add_leave(a,'Annual Leave','2026-12-02','2026-12-01','Test',ARRAY[1,2,3,4,5]); EXCEPTION WHEN OTHERS THEN msg:=SQLERRM; END;
  IF msg IS DISTINCT FROM 'End date is before the start date' THEN RAISE EXCEPTION 'Date order message wrong: %',msg; END IF;
  msg:=NULL; BEGIN PERFORM payroll_add_leave(a,'Annual Leave','2026-12-01','2026-12-01','  ',ARRAY[1,2,3,4,5]); EXCEPTION WHEN OTHERS THEN msg:=SQLERRM; END;
  IF msg IS DISTINCT FROM 'Enter a reason for the leave' THEN RAISE EXCEPTION 'Reason message wrong: %',msg; END IF;
  msg:=NULL; BEGIN PERFORM payroll_add_leave(c,'Annual Leave','2026-12-01','2026-12-01','Test',ARRAY[1,2,3,4,5]); EXCEPTION WHEN OTHERS THEN msg:=SQLERRM; END;
  IF msg IS DISTINCT FROM 'Leave records apply to full-time staff only' THEN RAISE EXCEPTION 'Casual message wrong: %',msg; END IF;
  -- Week supplied with the leave: saved for both months and as the standard week; days counted across the month end.
  lid:=payroll_add_leave(a,'Annual Leave','2026-11-30','2026-12-01','Test',ARRAY[1,2,3,4,5]);
  IF (SELECT days_requested FROM leave_requests l WHERE l.id=lid)<>2 THEN RAISE EXCEPTION 'Cross-month days wrong'; END IF;
  IF (SELECT payroll_working_days FROM employees WHERE employees.id=a) IS DISTINCT FROM ARRAY[1,2,3,4,5]
   OR (SELECT count(*) FROM payroll_monthly_overrides WHERE employee_id=a AND month IN('2026-11','2026-12') AND working_days=ARRAY[1,2,3,4,5])<>2 THEN RAISE EXCEPTION 'Working week not stored'; END IF;

  -- Bulk: B has 2 annual days left, Z has none.
  ent:=(SELECT final_annual_leave FROM calculate_annual_leave_entitlement(b,2026));
  INSERT INTO leave_requests(employee_id,type,start_date,end_date,days_requested,reason,status) VALUES
   (b,'Annual Leave','2026-01-05','2026-01-05',ent-2,'Rollback only','Approved'),
   (z,'Annual Leave','2026-01-05','2026-01-05',ent,'Rollback only','Approved');
  -- 30/03 to 03/04/2026 with 31/03 a public holiday: 4 working days.
  r:=leave_bulk_add(ARRAY[a,b,z,c],'Annual Leave','2026-03-30','2026-04-03',NULL,'{}'::jsonb,true);
  IF EXISTS(SELECT 1 FROM leave_requests WHERE employee_id IN(a,b,z,c) AND start_date>='2026-03-01' AND start_date<'2026-05-01') THEN RAISE EXCEPTION 'Dry run saved leave'; END IF;
  r:=leave_bulk_add(ARRAY[a,b,z,c],'Annual Leave','2026-03-30','2026-04-03',NULL,'{}'::jsonb,false);
  x:=(SELECT v FROM jsonb_array_elements(r) v WHERE v->>'employee_id'=a);
  IF (x->>'annual_days')::int<>4 OR (x->>'unpaid_days')::int<>0 OR x->>'skipped_reason' IS NOT NULL THEN RAISE EXCEPTION 'Full annual wrong: %',x; END IF;
  x:=(SELECT v FROM jsonb_array_elements(r) v WHERE v->>'employee_id'=b);
  IF (x->>'annual_days')::int<>2 OR (x->>'unpaid_days')::int<>2 THEN RAISE EXCEPTION 'Split wrong: %',x; END IF;
  IF NOT EXISTS(SELECT 1 FROM leave_requests WHERE employee_id=b AND type='Annual Leave' AND status='Approved' AND start_date='2026-03-30' AND end_date='2026-04-01' AND days_requested=2)
   OR NOT EXISTS(SELECT 1 FROM leave_requests WHERE employee_id=b AND type='Unpaid Leave' AND status='Approved' AND start_date='2026-04-02' AND end_date='2026-04-03' AND days_requested=2) THEN RAISE EXCEPTION 'Split rows wrong'; END IF;
  x:=(SELECT v FROM jsonb_array_elements(r) v WHERE v->>'employee_id'=z);
  IF (x->>'annual_days')::int<>0 OR (x->>'unpaid_days')::int<>4 THEN RAISE EXCEPTION 'Zero balance wrong: %',x; END IF;
  IF NOT EXISTS(SELECT 1 FROM leave_requests WHERE employee_id=z AND type='Unpaid Leave' AND start_date='2026-03-30' AND end_date='2026-04-03' AND days_requested=4)
   OR EXISTS(SELECT 1 FROM leave_requests WHERE employee_id=z AND type='Annual Leave' AND start_date>='2026-03-01') THEN RAISE EXCEPTION 'Zero balance rows wrong'; END IF;
  x:=(SELECT v FROM jsonb_array_elements(r) v WHERE v->>'employee_id'=c);
  IF x->>'skipped_reason' IS DISTINCT FROM 'Leave records apply to full-time staff only' OR EXISTS(SELECT 1 FROM leave_requests WHERE employee_id=c) THEN RAISE EXCEPTION 'Casual not skipped: %',x; END IF;
  -- Repeat: everyone is skipped for the overlap, nobody is blocked by anyone else.
  r:=leave_bulk_add(ARRAY[a,b],'Annual Leave','2026-04-01','2026-04-02',NULL,'{}'::jsonb,false);
  IF (SELECT count(*) FROM jsonb_array_elements(r) v WHERE v->>'skipped_reason'='Leave is already recorded on these dates')<>2 THEN RAISE EXCEPTION 'Overlap not skipped: %',r; END IF;
  -- Missing week is flagged, and a week supplied per employee is used.
  UPDATE employees SET payroll_working_days=NULL WHERE employees.id=z;
  r:=leave_bulk_add(ARRAY[z],'Annual Leave','2026-06-01','2026-06-02',NULL,'{}'::jsonb,true);
  IF NOT (r->0->>'needs_week')::boolean THEN RAISE EXCEPTION 'Missing week not flagged: %',r; END IF;
  r:=leave_bulk_add(ARRAY[z],'Annual Leave','2026-06-01','2026-06-02',NULL,jsonb_build_object(z,ARRAY[1,2]),false);
  IF (r->0->>'unpaid_days')::int<>2 OR (SELECT payroll_working_days FROM employees WHERE employees.id=z) IS DISTINCT FROM ARRAY[1,2] THEN RAISE EXCEPTION 'Supplied week not used: %',r; END IF;
  -- Permission: a caller without leave access is refused.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000098','email','nobody@example.invalid','role','authenticated')::text,true);
  msg:=NULL; BEGIN PERFORM leave_bulk_add(ARRAY[a],'Annual Leave','2026-07-01','2026-07-01'); EXCEPTION WHEN OTHERS THEN msg:=SQLERRM; END;
  IF msg IS DISTINCT FROM 'Leave administrator required' THEN RAISE EXCEPTION 'Permission not enforced: %',msg; END IF;
  RAISE EXCEPTION 'rollback' USING ERRCODE='LVT00';
 EXCEPTION WHEN SQLSTATE 'LVT00' THEN NULL;
 END;
END $$;