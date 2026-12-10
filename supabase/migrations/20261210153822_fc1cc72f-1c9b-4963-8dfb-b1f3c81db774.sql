CREATE OR REPLACE FUNCTION public.access_deletion_approvals(p_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'grading', coalesce((SELECT jsonb_agg(jsonb_build_object('id',g.id,'student_id',g.student_id,'student_name',g.student_name,
        'reason',g.reason,'requested_by',coalesce(g.requested_by_email,g.requested_by::text),'created_at',g.created_at,
        'slot',(SELECT gs.title FROM grading_registrations r JOIN grading_slots gs ON gs.id=r.slot_id WHERE r.id=g.registration_id)) ORDER BY g.created_at DESC)
      FROM grading_deletion_requests g WHERE g.status='pending'),'[]'::jsonb),
    'submissions', coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'source',x.source,'student_name',x.student_name,'reference_number',x.reference_number,
        'amount',x.amount,'invoice_id',x.invoice_id,'invoice_number',i.invoice_number,'student_id',i.student_id,'reason',x.reason,
        'requested_by',x.requested_by,'created_at',x.created_at) ORDER BY x.created_at DESC)
      FROM submission_deletion_requests x LEFT JOIN invoices i ON i.id=x.invoice_id WHERE x.status='pending'),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.access_grading_deletion_decide(p_password text, p_id uuid, p_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r grading_deletion_requests%ROWTYPE;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO r FROM grading_deletion_requests WHERE id=p_id AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or already reviewed'; END IF;
  IF p_approve THEN DELETE FROM grading_registrations WHERE id=r.registration_id; END IF;
  UPDATE grading_deletion_requests SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_submission_deletion_decide(p_password text, p_id uuid, p_approve boolean, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v submission_deletion_requests%ROWTYPE;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO v FROM submission_deletion_requests WHERE id=p_id AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or already reviewed'; END IF;
  IF p_approve THEN
    IF v.source='grading' THEN PERFORM admin_delete_grading_submission(v.record_id);
    ELSIF v.source='grading_registration' THEN PERFORM admin_delete_grading_registration(v.record_id);
    ELSIF v.source='competition' THEN PERFORM admin_delete_competition_submission(v.record_id);
    ELSIF v.source='seminar' THEN DELETE FROM seminar_payment_submissions WHERE id=v.record_id;
    ELSIF v.source='guards' THEN PERFORM admin_delete_guards_purchase(v.record_id);
    ELSIF v.source='school_fees' THEN PERFORM admin_delete_school_fees_submission(v.record_id, 'access:Hp97533488');
    ELSE RAISE EXCEPTION 'Unknown source %', v.source; END IF;
  END IF;
  UPDATE submission_deletion_requests SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now(), review_note=CASE WHEN p_approve THEN NULL ELSE p_reason END WHERE id=p_id;
END $$;

REVOKE ALL ON FUNCTION public.access_deletion_approvals(text), public.access_grading_deletion_decide(text,uuid,boolean), public.access_submission_deletion_decide(text,uuid,boolean,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_deletion_approvals(text), public.access_grading_deletion_decide(text,uuid,boolean), public.access_submission_deletion_decide(text,uuid,boolean,text) TO anon, authenticated;