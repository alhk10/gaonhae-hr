BEGIN;
DO $$
DECLARE e text:='__payroll_cpf_pr_test__'; c record; r jsonb; blocked boolean;
BEGIN
 INSERT INTO employees(id,name,first_name,nric,date_of_birth,residency_status,type,base_salary,join_date,bank_name,bank_account) VALUES(e,'CPF PR TEST','CPF','ROLLBACK-ONLY','1990-01-01','Permanent Resident Year 1','Full-Time',3000,'2025-01-01','TEST BANK','TEST ACCOUNT');
 -- Expected amounts worked from CPF Board Tables 1-5 (same cases as src/utils/cpfPermanentResident.test.ts).
 FOR c IN SELECT * FROM (VALUES
  ('G/G','2026-06-10'::date,'1990-01-01'::date,'2026-12',3000,150,120),('G/G','2026-06-10','1968-06-01','2026-12',3000,150,120),('G/G','2026-06-10','1964-06-01','2026-12',3000,150,105),('G/G','2026-06-10','1954-06-01','2026-12',3000,150,105),
  ('G/G','2025-06-10','1990-01-01','2026-12',3000,450,270),('G/G','2025-06-10','1968-06-01','2026-12',3000,375,180),('G/G','2025-06-10','1964-06-01','2026-12',3000,225,105),('G/G','2025-06-10','1958-06-01','2026-12',3000,150,105),
  ('F/G','2026-06-10','1990-01-01','2026-12',3000,150,510),('F/G','2026-06-10','1958-06-01','2026-12',3000,150,270),('F/G','2025-06-10','1968-06-01','2026-12',3000,375,480),('F/G','2025-06-10','1954-06-01','2026-12',3000,150,225),
  ('F/G','2025-06-10','1968-06-01','2025-12',3000,150,465),('F/G','2025-06-10','1968-06-01','2027-03',3000,375,495),
  ('F/F','2026-06-10','1990-01-01','2026-12',3000,600,510),
  ('G/G','2026-06-10','1990-01-01','2026-12',400,0,16),('G/G','2026-06-10','1990-01-01','2026-12',600,15,24),('G/G','2025-06-10','1990-01-01','2026-12',600,45,54),('G/G','2026-06-10','1990-01-01','2026-12',9000,400,320),
  ('G/G','2025-06-15','1990-01-01','2026-06',3000,150,120),('G/G','2025-06-15','1990-01-01','2026-07',3000,450,270),('G/G','2025-06-15','1990-01-01','2027-06',3000,450,270),(NULL,'2025-06-15','1990-01-01','2027-07',3000,600,510)
 ) v(scheme,granted,dob,period,ow,ee,er) LOOP
  UPDATE employees SET cpf_contribution_type=c.scheme,pr_start_date=c.granted,date_of_birth=c.dob WHERE id=e;
  r:=payroll_internal.cpf_amount(e,c.period,c.ow);
  IF (r->>'employeeCPF')::numeric<>c.ee OR (r->>'employerCPF')::numeric<>c.er THEN RAISE EXCEPTION 'PR CPF mismatch % % % % %: %',c.scheme,c.granted,c.dob,c.period,c.ow,r; END IF;
 END LOOP;
 UPDATE employees SET cpf_contribution_type=NULL,pr_start_date='2026-06-10' WHERE id=e;
 blocked:=false;BEGIN PERFORM payroll_internal.cpf_amount(e,'2026-12',3000);EXCEPTION WHEN OTHERS THEN blocked:=sqlerrm LIKE '%CPF Contribution Type%';END;IF NOT blocked THEN RAISE EXCEPTION 'Missing CPF type accepted';END IF;
 UPDATE employees SET pr_start_date=NULL,cpf_contribution_type='G/G' WHERE id=e;
 blocked:=false;BEGIN PERFORM payroll_internal.cpf_amount(e,'2026-12',3000);EXCEPTION WHEN OTHERS THEN blocked:=sqlerrm LIKE '%PR Start Date%';END;IF NOT blocked THEN RAISE EXCEPTION 'Missing PR start date accepted';END IF;
 UPDATE employees SET residency_status='Citizen' WHERE id=e;
 r:=payroll_internal.cpf_amount(e,'2026-12',3000);IF (r->>'employeeCPF')::numeric<>600 OR (r->>'employerCPF')::numeric<>510 THEN RAISE EXCEPTION 'Citizen CPF changed';END IF;
END $$;
ROLLBACK;
