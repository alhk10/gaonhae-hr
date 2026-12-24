-- Rollback-only: saved payroll confirmations, run with a signed-in user's own rights.
DO $$
DECLARE email text; e text:='__review_test__'; rid uuid; b jsonb; r jsonb; m text; f text:=repeat('a',64); f2 text:=repeat('b',64);
BEGIN
 SELECT employee_email INTO email FROM superadmin_users WHERE is_active LIMIT 1;
 BEGIN
  INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account,payroll_working_days) VALUES(e,'REVIEW TEST','REVIEW','REVIEW-RB','1990-01-01','Citizen','Full-Time',3000,'2025-01-01','TEST','1',ARRAY[1,2,3,4,5]);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000097','email',email,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  PERFORM public.payroll_save_settings(e,'2026-12',ARRAY[1,2,3,4,5],true,true,3000);
  rid:=public.payroll_open_run('2026-12','main');
  -- Saved, still there on a new read, replaced by a new confirmation, and removable.
  r:=public.payroll_save_review(rid,e,f);
  IF r->>'reviewed_by'<>email OR NOT EXISTS(SELECT 1 FROM public.payroll_run_reviews WHERE run_id=rid AND employee_id=e AND fingerprint=f) THEN RAISE EXCEPTION 'Confirmation not saved: %',r; END IF;
  PERFORM public.payroll_save_review(rid,e,f2);
  IF (SELECT array_agg(fingerprint) FROM public.payroll_run_reviews WHERE run_id=rid AND employee_id=e)<>ARRAY[f2] THEN RAISE EXCEPTION 'Confirmation not replaced'; END IF;
  PERFORM public.payroll_save_review(rid,e);
  IF EXISTS(SELECT 1 FROM public.payroll_run_reviews WHERE run_id=rid AND employee_id=e) THEN RAISE EXCEPTION 'Confirmation not removed'; END IF;
  m:=NULL; BEGIN PERFORM public.payroll_save_review(rid,e,'x'); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Review the employee card again' THEN RAISE EXCEPTION 'Bad fingerprint: %',m; END IF;
  m:=NULL; BEGIN INSERT INTO public.payroll_run_reviews VALUES(rid,e,f,'x',now()); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS NULL OR m NOT LIKE 'permission denied%' THEN RAISE EXCEPTION 'Direct write: %',m; END IF;

  -- An out-of-date confirmation cannot be locked; a matching one can, and then cannot be changed.
  PERFORM public.payroll_save_review(rid,e,f);
  b:=public.payroll_run_bundle(rid);
  r:=jsonb_build_object('employeeId',e,'type','Full-Time','grossSalary',3000,'baseSalary',3000,'leaveRecovery',0,'encashmentAmount',0,'additionalWages',0,'employeeCPF',600,'employerCPF',510,'totalCPF',1110,'totalDeductions',0,'approvedClaims',0,'netSalary',2400,'ordinaryWages',3000,'errors','[]'::jsonb,'sources',jsonb_build_array(jsonb_build_object('source_type','salary','source_id','2026-12','earning_month','2026-12','amount',3000),jsonb_build_object('source_type','deductions','source_id','2026-12','earning_month','2026-12','amount',0)));
  m:=NULL; BEGIN PERFORM public.payroll_confirm_run(rid,b->>'fingerprint',jsonb_build_array(r||jsonb_build_object('reviewFingerprint',f2))); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Confirm each employee again before locking payroll' THEN RAISE EXCEPTION 'Out-of-date lock: %',m; END IF;
  PERFORM public.payroll_confirm_run(rid,b->>'fingerprint',jsonb_build_array(r||jsonb_build_object('reviewFingerprint',f)));
  IF NOT EXISTS(SELECT 1 FROM public.payroll_records WHERE run_id=rid AND employee_id=e AND is_locked) THEN RAISE EXCEPTION 'Not locked'; END IF;
  m:=NULL; BEGIN PERFORM public.payroll_save_review(rid,e); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Payroll is already locked' THEN RAISE EXCEPTION 'Locked change: %',m; END IF;

  -- Other signed-in people and visitors are refused.
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-000000000098','email','nobody@example.invalid','role','authenticated')::text,true);
  m:=NULL; BEGIN PERFORM public.payroll_save_review(rid,e,f); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS DISTINCT FROM 'Payroll administrator required' THEN RAISE EXCEPTION 'Non-administrator: %',m; END IF;
  IF EXISTS(SELECT 1 FROM public.payroll_run_reviews) THEN RAISE EXCEPTION 'Non-administrator can read confirmations'; END IF;
  RESET ROLE; SET LOCAL ROLE anon;
  m:=NULL; BEGIN PERFORM public.payroll_save_review(rid,e,f); EXCEPTION WHEN OTHERS THEN m:=SQLERRM; END;
  IF m IS NULL OR m NOT LIKE 'permission denied%' THEN RAISE EXCEPTION 'Visitor: %',m; END IF;
  RESET ROLE;
  RAISE EXCEPTION USING ERRCODE='Z0002',MESSAGE='rollback';
 EXCEPTION WHEN SQLSTATE 'Z0002' THEN NULL;
 END;
END $$;
