CREATE OR REPLACE FUNCTION public.access_staff_approvals(p_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'leave', coalesce((SELECT jsonb_agg(jsonb_build_object('id',l.id,'employee',coalesce(e.display_name,e.name,l.employee_id),'type',l.type,
        'start_date',l.start_date,'end_date',l.end_date,'days',l.days_requested,'reason',l.reason,'certificate',l.medical_certificate,'created_at',coalesce(l.applied_date,l.created_at)) ORDER BY l.created_at DESC)
      FROM leave_requests l LEFT JOIN employees e ON e.id::text=l.employee_id WHERE l.status='Pending'),'[]'::jsonb),
    'claims', coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'employee',coalesce(e.display_name,e.name,c.employee_id),'type',c.type,
        'amount',c.amount,'description',c.description,'receipt_url',c.receipt_url,'created_at',coalesce(c.submitted_date,c.created_at)) ORDER BY c.created_at DESC)
      FROM claims c LEFT JOIN employees e ON e.id::text=c.employee_id WHERE c.status='Pending'),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.access_leave_decide(p_password text, p_id integer, p_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  UPDATE leave_requests SET status=CASE WHEN p_approve THEN 'Approved' ELSE 'Rejected' END, reviewed_by='access:Hp97533488', reviewed_date=now()
  WHERE id=p_id AND status='Pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or already reviewed'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.access_claim_decide(p_password text, p_id integer, p_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  UPDATE claims SET status=CASE WHEN p_approve THEN 'Approved' ELSE 'Rejected' END, reviewed_by='access:Hp97533488', reviewed_date=now()
  WHERE id=p_id AND status='Pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'Claim not found or already reviewed'; END IF;
END $$;

REVOKE ALL ON FUNCTION public.access_staff_approvals(text), public.access_leave_decide(text,integer,boolean), public.access_claim_decide(text,integer,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_staff_approvals(text), public.access_leave_decide(text,integer,boolean), public.access_claim_decide(text,integer,boolean) TO anon, authenticated;