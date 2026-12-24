CREATE TABLE public.payroll_run_reviews(
 run_id uuid NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
 employee_id text NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
 fingerprint text NOT NULL,
 reviewed_by text NOT NULL,
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(run_id,employee_id)
);
REVOKE ALL ON public.payroll_run_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.payroll_run_reviews TO authenticated;
GRANT ALL ON public.payroll_run_reviews TO service_role;
ALTER TABLE public.payroll_run_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY payroll_review_admin_read ON public.payroll_run_reviews FOR SELECT TO authenticated USING (public.has_admin_access('payroll') OR public.get_current_user_role()='superadmin');
CREATE INDEX payroll_run_reviews_employee_idx ON public.payroll_run_reviews(employee_id);

CREATE FUNCTION payroll_internal.payroll_save_review(p_run_id uuid, p_employee text, p_fingerprint text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r payroll_runs; saved payroll_run_reviews;
BEGIN
 PERFORM public._payroll_guard();
 SELECT * INTO r FROM payroll_runs WHERE id=p_run_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Run not found'; END IF;
 IF r.status<>'draft' THEN RAISE EXCEPTION 'Payroll is already locked'; END IF;
 -- A null fingerprint removes the confirmation.
 IF p_fingerprint IS NULL THEN
  DELETE FROM payroll_run_reviews WHERE run_id=p_run_id AND employee_id=p_employee;
  IF FOUND THEN INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_review_removed',jsonb_build_object('employee',p_employee,'period',r.period,'run',p_run_id)); END IF;
  RETURN NULL;
 END IF;
 IF p_fingerprint !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Review the employee card again'; END IF;
 IF NOT EXISTS(SELECT 1 FROM employees WHERE id=p_employee) THEN RAISE EXCEPTION 'Employee not found'; END IF;
 INSERT INTO payroll_run_reviews(run_id,employee_id,fingerprint,reviewed_by) VALUES(p_run_id,p_employee,p_fingerprint,coalesce(auth.jwt()->>'email','unknown'))
 ON CONFLICT(run_id,employee_id) DO UPDATE SET fingerprint=excluded.fingerprint,reviewed_by=excluded.reviewed_by,reviewed_at=now()
 RETURNING * INTO saved;
 INSERT INTO security_audit_log(user_email,action,details) VALUES(auth.jwt()->>'email','payroll_review_confirmed',jsonb_build_object('employee',p_employee,'period',r.period,'run',p_run_id));
 RETURN to_jsonb(saved);
END $function$;
CREATE FUNCTION public.payroll_save_review(p_run_id uuid, p_employee text, p_fingerprint text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql SET search_path TO 'public' AS $function$ SELECT payroll_internal.payroll_save_review(p_run_id,p_employee,p_fingerprint) $function$;
REVOKE ALL ON FUNCTION payroll_internal.payroll_save_review(uuid,text,text), public.payroll_save_review(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION payroll_internal.payroll_save_review(uuid,text,text), public.payroll_save_review(uuid,text,text) TO authenticated;

-- Once a run has saved confirmations, only employees whose saved confirmation matches can be locked.
-- A run without any keeps working for the page version that does not save them yet.
DO $patch$
DECLARE d text; anchor text:='RAISE EXCEPTION ''Employee requires review''; END IF;';
BEGIN
 d:=pg_get_functiondef('payroll_internal.payroll_confirm_run(uuid,text,jsonb)'::regprocedure);
 IF (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1 THEN RAISE EXCEPTION 'Unexpected payroll_confirm_run definition'; END IF;
 EXECUTE replace(d,anchor,anchor||' IF EXISTS(SELECT 1 FROM payroll_run_reviews v WHERE v.run_id=p_run_id) AND NOT EXISTS(SELECT 1 FROM payroll_run_reviews v WHERE v.run_id=p_run_id AND v.employee_id=emp AND v.fingerprint=row->>''reviewFingerprint'') THEN RAISE EXCEPTION ''Confirm each employee again before locking payroll''; END IF;');
END $patch$;