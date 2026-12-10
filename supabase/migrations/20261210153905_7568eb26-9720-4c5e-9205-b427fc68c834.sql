CREATE OR REPLACE FUNCTION public.access_deletion_approvals(p_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'grading', coalesce((SELECT jsonb_agg(jsonb_build_object('id',g.id,'student_id',g.student_id,'student_name',g.student_name,
        'reason',g.reason,'requested_by',coalesce(g.requested_by_email,g.requested_by::text),'created_at',g.created_at,
        'slot',(SELECT gs.title FROM grading_registrations r JOIN grading_slots gs ON gs.id=r.grading_slot_id WHERE r.id=g.registration_id)) ORDER BY g.created_at DESC)
      FROM grading_deletion_requests g WHERE g.status='pending'),'[]'::jsonb),
    'submissions', coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'source',x.source,'student_name',x.student_name,'reference_number',x.reference_number,
        'amount',x.amount,'invoice_id',x.invoice_id,'invoice_number',i.invoice_number,'student_id',i.student_id,'reason',x.reason,
        'requested_by',x.requested_by,'created_at',x.created_at) ORDER BY x.created_at DESC)
      FROM submission_deletion_requests x LEFT JOIN invoices i ON i.id=x.invoice_id WHERE x.status='pending'),'[]'::jsonb));
END $$;