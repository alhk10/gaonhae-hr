CREATE OR REPLACE FUNCTION payroll_internal.cpf_amount(p_employee text, p_period text, p_ow numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE e employees; yr integer; age_months integer; band integer; er numeric; ee numeric; raw_e numeric:=0; raw_total numeric:=0; total numeric; emp numeric; ceiling numeric; pr_diff integer; pr_year integer:=3; scheme text:='F/F'; BEGIN SELECT * INTO e FROM employees WHERE id=p_employee; IF e.residency_status IN('Work Permit','S Pass','Employment Pass') THEN RETURN jsonb_build_object('employeeCPF',0,'employerCPF',0); END IF; yr:=substring(p_period,1,4)::integer; IF yr NOT IN(2025,2026,2027) OR e.date_of_birth IS NULL THEN RAISE EXCEPTION 'Verify CPF period and birth date'; END IF;
IF e.residency_status NOT IN('Citizen','Singapore Citizen','Citizen/Singapore Citizen') THEN
 IF e.residency_status NOT ILIKE '%resident%' AND e.residency_status NOT ILIKE 'PR%' THEN RAISE EXCEPTION 'Verify CPF status'; END IF;
 IF e.pr_start_date IS NULL THEN RAISE EXCEPTION 'Enter the PR Start Date on the employee record before calculating CPF'; END IF;
 -- CPF Board: year 2 starts the month after the first anniversary, year 3 the month after the second.
 pr_diff:=(yr-extract(year from e.pr_start_date)::integer)*12+substring(p_period,6,2)::integer-extract(month from e.pr_start_date)::integer;
 IF pr_diff<0 THEN RAISE EXCEPTION 'CPF month is before the PR Start Date'; END IF;
 pr_year:=CASE WHEN pr_diff<=12 THEN 1 WHEN pr_diff<=24 THEN 2 ELSE 3 END;
 IF pr_year<3 THEN scheme:=upper(btrim(coalesce(e.cpf_contribution_type,''))); IF scheme NOT IN('G/G','F/G','F/F') THEN RAISE EXCEPTION 'Choose the CPF Contribution Type (G/G, F/G or F/F) on the employee record for this first/second-year PR'; END IF; END IF;
END IF;
age_months:=(yr-extract(year from e.date_of_birth)::integer)*12+substring(p_period,6,2)::integer-extract(month from e.date_of_birth)::integer;
band:=CASE WHEN age_months<=55*12 THEN 1 WHEN age_months<=60*12 THEN 2 WHEN age_months<=65*12 THEN 3 WHEN age_months<=70*12 THEN 4 ELSE 5 END;
ee:=CASE yr WHEN 2025 THEN (ARRAY[.20,.17,.115,.075,.05])[band] WHEN 2026 THEN (ARRAY[.20,.18,.125,.075,.05])[band] ELSE (ARRAY[.20,.19,.13,.075,.05])[band] END;
er:=CASE yr WHEN 2025 THEN (ARRAY[.17,.155,.12,.09,.075])[band] WHEN 2026 THEN (ARRAY[.17,.16,.125,.09,.075])[band] ELSE (ARRAY[.17,.165,.13,.09,.075])[band] END;ceiling:=CASE yr WHEN 2025 THEN 7400 ELSE 8000 END;
-- CPF Board Tables 2-5: graduated rates unchanged since 2016. G/G graduates both shares; F/G keeps the full employer rate.
IF pr_year<3 AND scheme<>'F/F' THEN
 ee:=CASE pr_year WHEN 1 THEN (ARRAY[.05,.05,.05,.05,.05])[band] ELSE (ARRAY[.15,.125,.075,.05,.05])[band] END;
 IF scheme='G/G' THEN er:=CASE pr_year WHEN 1 THEN (ARRAY[.04,.04,.035,.035,.035])[band] ELSE (ARRAY[.09,.06,.035,.035,.035])[band] END; END IF;
END IF;
IF p_ow>50 THEN IF p_ow<=500 THEN raw_total:=er*p_ow; ELSIF p_ow<=750 THEN raw_e:=ee*3*(p_ow-500);raw_total:=er*p_ow+raw_e; ELSE raw_e:=ee*least(p_ow,ceiling);raw_total:=(ee+er)*least(p_ow,ceiling); END IF; END IF;emp:=floor(raw_e);total:=round(raw_total);RETURN jsonb_build_object('employeeCPF',emp,'employerCPF',total-emp); END $function$;