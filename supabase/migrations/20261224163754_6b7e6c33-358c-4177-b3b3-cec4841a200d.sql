CREATE TABLE public.payroll_payment_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),run_id uuid NOT NULL REFERENCES public.payroll_runs(id),employee_id text NOT NULL REFERENCES public.employees(id),kind text NOT NULL,amount numeric(14,2) NOT NULL,payment_date date NOT NULL,reference text NOT NULL,reason text NOT NULL DEFAULT '',actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.payroll_payment_entries TO authenticated; GRANT ALL ON public.payroll_payment_entries TO service_role;
ALTER TABLE public.payroll_payment_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY payroll_payments_admin_read ON public.payroll_payment_entries FOR SELECT TO authenticated USING (public.has_admin_access('payroll') OR public.get_current_user_role()='superadmin');
CREATE INDEX payroll_payments_run_employee ON public.payroll_payment_entries(run_id,employee_id); CREATE INDEX payroll_payments_employee ON public.payroll_payment_entries(employee_id);
CREATE TRIGGER payroll_payments_touch BEFORE UPDATE ON public.payroll_payment_entries FOR EACH ROW EXECUTE FUNCTION public._payroll_touch();
ALTER TABLE public.payroll_runs ADD COLUMN editing_employee_ids jsonb NOT NULL DEFAULT '[]', ADD COLUMN previous_cpf jsonb NOT NULL DEFAULT '{}';
CREATE FUNCTION payroll_internal.payment_total(p_run uuid,p_employee text) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT coalesce(sum(amount),0) FROM payroll_payment_entries WHERE run_id=p_run AND employee_id=p_employee $$;
REVOKE ALL ON FUNCTION payroll_internal.payment_total(uuid,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION payroll_internal.payroll_unlock_run(p_run uuid,p_employees jsonb,p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r payroll_runs; rec payroll_records; x jsonb; emp text; sent numeric; BEGIN
PERFORM _payroll_guard(); SELECT * INTO r FROM payroll_runs WHERE id=p_run FOR UPDATE;
IF NOT FOUND OR r.status NOT IN('confirmed','closed') THEN RAISE EXCEPTION 'Open a confirmed payroll to unlock it'; END IF;
IF nullif(trim(p_reason),'') IS NULL OR jsonb_typeof(p_employees)<>'array' OR jsonb_array_length(p_employees)>100 THEN RAISE EXCEPTION 'Select employees and enter a reason'; END IF;
IF (SELECT count(*) FROM jsonb_array_elements(p_employees))<>(SELECT count(DISTINCT x->>'employeeId') FROM jsonb_array_elements(p_employees) x) THEN RAISE EXCEPTION 'Select each employee once'; END IF;
FOR x IN SELECT value FROM jsonb_array_elements(p_employees) LOOP
emp:=x->>'employeeId'; SELECT * INTO rec FROM payroll_records WHERE run_id=p_run AND employee_id=emp FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Employee is not locked in this payroll'; END IF;
IF x->>'paymentChoice' NOT IN('sent','not_sent') OR x->>'paymentChoice' IS NULL THEN RAISE EXCEPTION 'Choose whether the payment was sent'; END IF;
IF EXISTS(SELECT 1 FROM payroll_records h JOIN payroll_runs rr ON rr.id=h.run_id WHERE h.employee_id=emp AND h.run_id<>p_run AND (rr.period>r.period OR (rr.period=r.period AND r.kind='main' AND rr.kind='supplement'))) THEN RAISE EXCEPTION 'Unlock the later payroll or same-month supplement for % first',emp; END IF;
IF rec.salary_paid AND NOT EXISTS(SELECT 1 FROM payroll_payment_entries WHERE run_id=p_run AND employee_id=emp) THEN
INSERT INTO payroll_payment_entries(run_id,employee_id,kind,amount,payment_date,reference,reason,actor) VALUES(p_run,emp,'salary',(rec.payroll_data->>'netSalary')::numeric,coalesce((rec.payroll_data->>'salaryPaymentDate')::date,(rec.salary_paid_at AT TIME ZONE 'Asia/Singapore')::date),coalesce(rec.payroll_data->>'salaryReference','Previously recorded payment'),p_reason,auth.jwt()->>'email'); END IF;
sent:=payroll_internal.payment_total(p_run,emp);
IF x->>'paymentChoice'='not_sent' AND sent<>0 THEN INSERT INTO payroll_payment_entries(run_id,employee_id,kind,amount,payment_date,reference,reason,actor) VALUES(p_run,emp,'cancelled',-sent,(now() AT TIME ZONE 'Asia/Singapore')::date,'Payment not sent',p_reason,auth.jwt()->>'email'); END IF;
PERFORM set_config('app.payroll_action','on',true);
UPDATE claims SET paid_in_payroll_month=NULL WHERE employee_id=emp AND paid_in_payroll_month=r.period AND id::text IN(SELECT source_id FROM payroll_source_allocations WHERE run_id=p_run AND employee_id=emp AND source_type='claim');
UPDATE leave_encashment_records SET payroll_month=NULL,payroll_year=NULL WHERE payroll_month=r.period AND id::text IN(SELECT source_id FROM payroll_source_allocations WHERE run_id=p_run AND employee_id=emp AND source_type='encashment');
DELETE FROM payroll_source_allocations WHERE run_id=p_run AND employee_id=emp;
DELETE FROM payroll_records WHERE id=rec.id; DELETE FROM payroll_run_reviews WHERE run_id=p_run AND employee_id=emp;
INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_unlocked_employee',jsonb_build_object('run',p_run,'employee',emp,'reason',p_reason,'bankAmount',rec.payroll_data->'netSalary','paymentChoice',x->>'paymentChoice','sent',sent,'cpf',r.cpf_reference));
END LOOP;
IF r.cpf_reference IS NOT NULL THEN UPDATE payroll_records SET cpf_paid=false,cpf_paid_at=NULL,cpf_paid_by=NULL,payroll_data=payroll_data-'cpfReference'-'cpfSubmittedAt' WHERE run_id=p_run; END IF;
UPDATE payroll_runs SET status='draft',editing_employee_ids=(SELECT coalesce(jsonb_agg(v->>'employeeId'),'[]') FROM jsonb_array_elements(p_employees) v),previous_cpf=CASE WHEN r.cpf_reference IS NULL THEN previous_cpf ELSE jsonb_build_object('reference',r.cpf_reference,'total',(SELECT coalesce(sum((payroll_data->>'totalCPF')::numeric),0) FROM payroll_records WHERE run_id=p_run)) END,cpf_reference=NULL,confirmed_at=NULL,confirmed_by=NULL WHERE id=p_run;
PERFORM set_config('app.payroll_action','off',true);
INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_reopened',jsonb_build_object('run',p_run,'reason',p_reason,'employees',p_employees)); END $$;
CREATE FUNCTION public.payroll_unlock_run(p_run uuid,p_employees jsonb,p_reason text) RETURNS void LANGUAGE sql SET search_path=public AS $$ SELECT payroll_internal.payroll_unlock_run(p_run,p_employees,p_reason) $$;
REVOKE ALL ON FUNCTION public.payroll_unlock_run(uuid,jsonb,text),payroll_internal.payroll_unlock_run(uuid,jsonb,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.payroll_unlock_run(uuid,jsonb,text),payroll_internal.payroll_unlock_run(uuid,jsonb,text) TO authenticated;
ALTER FUNCTION payroll_internal.payroll_confirm_run(uuid,text,jsonb) RENAME TO _before_unlock_confirm;
REVOKE ALL ON FUNCTION payroll_internal._before_unlock_confirm(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION payroll_internal.payroll_confirm_run(p_run_id uuid,p_fingerprint text,p_rows jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r payroll_runs; row jsonb; emp text; sent numeric; lastpay payroll_payment_entries; BEGIN
PERFORM _payroll_guard();SELECT * INTO r FROM payroll_runs WHERE id=p_run_id FOR UPDATE;IF r.status='confirmed' THEN RETURN;END IF;
IF r.status<>'draft' THEN RAISE EXCEPTION 'Payroll is not editable';END IF;
IF r.kind='supplement' AND EXISTS(SELECT 1 FROM payroll_runs WHERE period=r.period AND kind='main' AND status='draft') THEN RAISE EXCEPTION 'Lock the main payroll before confirming a supplement';END IF;
IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(r.editing_employee_ids) e WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE x->>'employeeId'=e)) THEN RAISE EXCEPTION 'Review every unlocked employee before locking payroll';END IF;
IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE EXISTS(SELECT 1 FROM payroll_records WHERE run_id=p_run_id AND employee_id=x->>'employeeId')) THEN RAISE EXCEPTION 'Unlock an employee before changing their confirmed figures';END IF;
IF (SELECT count(*) FROM jsonb_array_elements(p_rows))<>(SELECT count(DISTINCT x->>'employeeId') FROM jsonb_array_elements(p_rows) x) THEN RAISE EXCEPTION 'Confirm each employee once'; END IF;
PERFORM payroll_internal._before_unlock_confirm(p_run_id,p_fingerprint,p_rows);
PERFORM set_config('app.payroll_action','on',true);
FOR row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP emp:=row->>'employeeId';sent:=payroll_internal.payment_total(p_run_id,emp);
IF sent>0 THEN
SELECT * INTO lastpay FROM payroll_payment_entries WHERE run_id=p_run_id AND employee_id=emp AND kind IN('salary','topup','repayment') ORDER BY created_at DESC LIMIT 1;
UPDATE payroll_records SET salary_paid=true,salary_paid_at=lastpay.payment_date::timestamp AT TIME ZONE 'Asia/Singapore',salary_paid_by=lastpay.actor,payroll_data=payroll_data||jsonb_build_object('salaryPaymentDate',lastpay.payment_date,'salaryReference',lastpay.reference) WHERE run_id=p_run_id AND employee_id=emp;
UPDATE payroll_source_allocations SET state='paid' WHERE run_id=p_run_id AND employee_id=emp;
UPDATE claims SET paid_in_payroll_month=r.period WHERE employee_id=emp AND id::text IN(SELECT source_id FROM payroll_source_allocations WHERE run_id=p_run_id AND employee_id=emp AND source_type='claim');
UPDATE leave_encashment_records SET payroll_month=r.period,payroll_year=left(r.period,4)::integer WHERE id::text IN(SELECT source_id FROM payroll_source_allocations WHERE run_id=p_run_id AND employee_id=emp AND source_type='encashment');END IF;
END LOOP;
UPDATE payroll_runs SET editing_employee_ids='[]' WHERE id=p_run_id;PERFORM set_config('app.payroll_action','off',true); END $$;
REVOKE ALL ON FUNCTION payroll_internal.payroll_confirm_run(uuid,text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION payroll_internal.payroll_confirm_run(uuid,text,jsonb) TO authenticated;
ALTER FUNCTION payroll_internal.payroll_run_action(uuid,text,text,text,date) RENAME TO _before_unlock_action;
REVOKE ALL ON FUNCTION payroll_internal._before_unlock_action(uuid,text,text,text,date) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION payroll_internal.payroll_run_action(p_run_id uuid,p_action text,p_employee text,p_reference text,p_date date) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r payroll_runs; rec payroll_records; sent numeric; delta numeric; BEGIN
PERFORM _payroll_guard();SELECT * INTO r FROM payroll_runs WHERE id=p_run_id FOR UPDATE;IF r.status<>'confirmed' THEN RAISE EXCEPTION 'Lock payroll before recording payments';END IF;
IF nullif(trim(p_reference),'') IS NULL OR p_date IS NULL OR p_date>(now() AT TIME ZONE 'Asia/Singapore')::date THEN RAISE EXCEPTION 'Enter the actual reference and date';END IF;
IF p_action IN('salary','topup','repayment') THEN
SELECT * INTO rec FROM payroll_records WHERE run_id=p_run_id AND employee_id=p_employee FOR UPDATE;IF NOT FOUND THEN RAISE EXCEPTION 'Employee is not in this payroll';END IF;
IF rec.salary_paid AND NOT EXISTS(SELECT 1 FROM payroll_payment_entries WHERE run_id=p_run_id AND employee_id=p_employee) THEN INSERT INTO payroll_payment_entries(run_id,employee_id,kind,amount,payment_date,reference,actor) VALUES(p_run_id,p_employee,'salary',(rec.payroll_data->>'netSalary')::numeric,(rec.payroll_data->>'salaryPaymentDate')::date,rec.payroll_data->>'salaryReference',coalesce(rec.salary_paid_by,auth.jwt()->>'email')); END IF;
sent:=payroll_internal.payment_total(p_run_id,p_employee);delta:=round((rec.payroll_data->>'netSalary')::numeric-sent,2);
IF delta=0 AND rec.salary_paid THEN RETURN;END IF;
IF p_action='repayment' AND delta>=0 OR p_action='topup' AND (delta<=0 OR sent<=0) OR p_action='salary' AND sent>0 AND delta<>0 THEN RAISE EXCEPTION 'Payment changed; refresh payroll';END IF;
IF delta<0 AND p_action<>'repayment' THEN RAISE EXCEPTION 'Record the repayment instead';END IF;
INSERT INTO payroll_payment_entries(run_id,employee_id,kind,amount,payment_date,reference,actor) VALUES(p_run_id,p_employee,p_action,delta,p_date,p_reference,auth.jwt()->>'email');
IF NOT rec.salary_paid THEN PERFORM payroll_internal._before_unlock_action(p_run_id,'salary',p_employee,p_reference,p_date); ELSE PERFORM set_config('app.payroll_action','on',true);UPDATE payroll_records SET salary_paid_at=p_date::timestamp AT TIME ZONE 'Asia/Singapore',payroll_data=payroll_data||jsonb_build_object('salaryPaymentDate',p_date,'salaryReference',p_reference) WHERE id=rec.id;PERFORM set_config('app.payroll_action','off',true);END IF;
ELSIF p_action IN('close','cpf_submit') THEN
IF EXISTS(SELECT 1 FROM payroll_records pr WHERE run_id=p_run_id AND (NOT salary_paid OR (EXISTS(SELECT 1 FROM payroll_payment_entries WHERE run_id=p_run_id AND employee_id=pr.employee_id) AND payroll_internal.payment_total(p_run_id,pr.employee_id) IS DISTINCT FROM (pr.payroll_data->>'netSalary')::numeric))) THEN RAISE EXCEPTION 'Settle all salary payments, top-ups and repayments first';END IF;
PERFORM payroll_internal._before_unlock_action(p_run_id,p_action,p_employee,p_reference,p_date);
ELSE PERFORM payroll_internal._before_unlock_action(p_run_id,p_action,p_employee,p_reference,p_date);END IF;
END $$;
REVOKE ALL ON FUNCTION payroll_internal.payroll_run_action(uuid,text,text,text,date) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION payroll_internal.payroll_run_action(uuid,text,text,text,date) TO authenticated;
ALTER FUNCTION payroll_internal.payroll_run_bundle(uuid) RENAME TO _before_unlock_bundle;
REVOKE ALL ON FUNCTION payroll_internal._before_unlock_bundle(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION payroll_internal.payroll_run_bundle(p_run_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ DECLARE b jsonb; BEGIN PERFORM _payroll_guard();b:=payroll_internal._before_unlock_bundle(p_run_id)-'fingerprint';b:=b||jsonb_build_object('payment_entries',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY created_at) FROM payroll_payment_entries e WHERE run_id=p_run_id),'[]'));RETURN b||jsonb_build_object('fingerprint',md5((b-'run')::text));END $$;
REVOKE ALL ON FUNCTION payroll_internal.payroll_run_bundle(uuid) FROM PUBLIC,anon;GRANT EXECUTE ON FUNCTION payroll_internal.payroll_run_bundle(uuid) TO authenticated;
-- The base confirmer resolves the public bundle entry point at runtime after its original snapshot calculation.
DO $$ DECLARE d text; BEGIN SELECT pg_get_functiondef('payroll_internal._before_unlock_confirm(uuid,text,jsonb)'::regprocedure) INTO d; d:=replace(d,'bundle:=payroll_internal.payroll_run_bundle(p_run_id)','bundle:=payroll_internal.payroll_run_bundle(p_run_id)');EXECUTE d; END $$;
DROP POLICY "Employees can view own payroll" ON public.payroll_records;
CREATE POLICY "Employees can view own payroll" ON public.payroll_records FOR SELECT TO authenticated USING(employee_id=public.get_current_employee_id() AND salary_paid);