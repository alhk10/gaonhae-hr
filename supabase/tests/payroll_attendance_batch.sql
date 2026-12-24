-- Rollback-only: one employee's inline edits are atomic, guarded and stale-safe.
DO $$
DECLARE email text; br text; b19 text; b20 text; s19 jsonb; s20 jsonb; r jsonb; m text; rid uuid;
BEGIN
 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 SELECT id INTO br FROM branches WHERE name='Balmoral';
 BEGIN
 INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account) VALUES('__batch_casual__','BATCH CASUAL','BATCH','BATCH-RB','1990-01-01','Citizen','Casual',NULL,'2026-04-30','TEST','2');
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000097','email',email,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 b19:=public.payroll_save_casual_work('__batch_casual__','2026-12-19',br,'08:58','17:02')->>'booking_id';
 b20:=public.payroll_save_casual_work('__batch_casual__','2026-12-20',br,'07:40','14:48')->>'booking_id';
 RESET ROLE;
 SELECT jsonb_build_object('bookings',(SELECT jsonb_agg(jsonb_build_object('id',id::text,'branch',branch_id::text,'status',status) ORDER BY id::text) FROM slot_bookings_new WHERE id=b19),'attendance',(SELECT jsonb_agg(jsonb_build_object('id',id::text,'checkIn',check_in::text,'checkOut',check_out::text,'location',location,'status',status) ORDER BY id::text) FROM attendance WHERE employee_id='__batch_casual__' AND date='2026-12-19')) INTO s19;
 SELECT jsonb_build_object('bookings',(SELECT jsonb_agg(jsonb_build_object('id',id::text,'branch',branch_id::text,'status',status) ORDER BY id::text) FROM slot_bookings_new WHERE id=b20),'attendance',(SELECT jsonb_agg(jsonb_build_object('id',id::text,'checkIn',check_in::text,'checkOut',check_out::text,'location',location,'status',status) ORDER BY id::text) FROM attendance WHERE employee_id='__batch_casual__' AND date='2026-12-20')) INTO s20;
 SET LOCAL ROLE authenticated;
 -- An invalid second row rolls back the first row too.
 m:=NULL; BEGIN PERFORM public.payroll_save_casual_work_batch('__batch_casual__',jsonb_build_array(jsonb_build_object('action','save','date','2026-12-19','bookingId',b19,'branchId',br,'checkIn','09:30','checkOut','17:02','expected',s19),jsonb_build_object('action','save','date','2026-12-20','bookingId',b20,'branchId',br,'checkIn','17:48','checkOut','07:40','expected',s20))); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
 IF m IS NULL OR m NOT LIKE '%20/12/2026%Clock-out must be after clock-in%' THEN RAISE EXCEPTION 'Invalid batch not refused: %',m; END IF;
 RESET ROLE;
 IF (SELECT check_in FROM attendance WHERE employee_id='__batch_casual__' AND date='2026-12-19')<>'08:58'::time THEN RAISE EXCEPTION 'Partial batch saved'; END IF;
 SET LOCAL ROLE authenticated;
 r:=public.payroll_save_casual_work_batch('__batch_casual__',jsonb_build_array(jsonb_build_object('action','save','date','2026-12-19','bookingId',b19,'branchId',br,'checkIn','08:58','checkOut','17:02','expected',s19),jsonb_build_object('action','save','date','2026-12-20','bookingId',b20,'branchId',br,'checkIn','07:40','checkOut','17:48','expected',s20)));
 IF jsonb_array_length(r->'changes')<>2 OR (r->'changes'->1->>'amount')::numeric<>92 THEN RAISE EXCEPTION 'Wrong batch result: %',r; END IF;
 -- Repeating an old source snapshot never overwrites the saved times.
 m:=NULL; BEGIN PERFORM public.payroll_save_casual_work_batch('__batch_casual__',jsonb_build_array(jsonb_build_object('action','save','date','2026-12-20','bookingId',b20,'branchId',br,'checkIn','09:00','checkOut','17:00','expected',s20))); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
 IF m IS NULL OR m NOT LIKE '%20/12/2026 changed since opened%' THEN RAISE EXCEPTION 'Stale snapshot not refused: %',m; END IF;
 RESET ROLE;
 SELECT jsonb_build_object('bookings',(SELECT jsonb_agg(jsonb_build_object('id',id::text,'branch',branch_id::text,'status',status) ORDER BY id::text) FROM slot_bookings_new WHERE id=b20),'attendance',(SELECT jsonb_agg(jsonb_build_object('id',id::text,'checkIn',check_in::text,'checkOut',check_out::text,'location',location,'status',status) ORDER BY id::text) FROM attendance WHERE employee_id='__batch_casual__' AND date='2026-12-20')) INTO s20;
 SET LOCAL ROLE authenticated;
 -- Remove and replace the same date in one transaction, with no duplicate booking.
 r:=public.payroll_save_casual_work_batch('__batch_casual__',jsonb_build_array(jsonb_build_object('action','remove','date','2026-12-20','bookingId',b20,'expected',s20),jsonb_build_object('action','save','date','2026-12-20','branchId',br,'checkIn','07:40','checkOut','17:48','expected',s20)));
 IF jsonb_array_length(r->'changes')<>2 THEN RAISE EXCEPTION 'Replacement not saved'; END IF;
 b20:=r->'changes'->1->>'booking_id';
 RESET ROLE;
 IF (SELECT count(*) FROM slot_bookings_new WHERE employee_id='__batch_casual__' AND date='2026-12-20' AND status='approved')<>1 THEN RAISE EXCEPTION 'Duplicate replacement'; END IF;
 SELECT jsonb_build_object('bookings',(SELECT jsonb_agg(jsonb_build_object('id',id::text,'branch',branch_id::text,'status',status) ORDER BY id::text) FROM slot_bookings_new WHERE id=b20),'attendance',(SELECT jsonb_agg(jsonb_build_object('id',id::text,'checkIn',check_in::text,'checkOut',check_out::text,'location',location,'status',status) ORDER BY id::text) FROM attendance WHERE employee_id='__batch_casual__' AND date='2026-12-20')) INTO s20;
 SET LOCAL ROLE authenticated;
 rid:=public.payroll_open_run('2026-12','main');
 RESET ROLE;
 PERFORM set_config('app.payroll_action','on',true);
 INSERT INTO payroll_records(id,employee_id,year,month,payroll_data,salary_paid,is_locked,run_id) VALUES('__batch_record__','__batch_casual__',2026,'2026-12','{}',false,true,rid);
 PERFORM set_config('app.payroll_action','off',true);
 SET LOCAL ROLE authenticated;
 m:=NULL; BEGIN PERFORM public.payroll_save_casual_work_batch('__batch_casual__',jsonb_build_array(jsonb_build_object('action','remove','date','2026-12-20','bookingId',b20,'expected',s20))); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
 IF m IS NULL OR m NOT LIKE 'Confirmed payroll%' THEN RAISE EXCEPTION 'Locked payroll not refused: %',m; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000098','email','nobody@example.invalid','role','authenticated')::text,true);
 m:=NULL; BEGIN PERFORM public.payroll_save_casual_work_batch('__batch_casual__','[]'); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
 IF m IS DISTINCT FROM 'Payroll administrator required' THEN RAISE EXCEPTION 'Non-admin batch allowed: %',m; END IF;
 RESET ROLE;
 IF has_function_privilege('anon','public.payroll_save_casual_work_batch(text,jsonb)','EXECUTE') OR has_function_privilege('anon','payroll_internal.payroll_save_casual_work_batch(text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous batch access'; END IF;
 RAISE EXCEPTION USING ERRCODE='Z0002',MESSAGE='rollback';
 EXCEPTION WHEN SQLSTATE 'Z0002' THEN NULL;
 END;
END $$;
