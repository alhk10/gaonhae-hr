CREATE OR REPLACE FUNCTION public.access_pending_approvals(p_password text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'refunds', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'student_id', r.request_data->>'student_id', 'student_name', r.student_name,
        'amount', (r.request_data->>'amount')::numeric, 'reason', r.request_data->>'reason',
        'requested_by', r.requested_by_email, 'created_at', r.created_at) ORDER BY r.created_at)
      FROM invoice_action_requests r WHERE r.action_type='credit_refund' AND r.status='pending'), '[]'::jsonb),
    'deletions', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', d.id, 'invoice_id', d.invoice_id, 'invoice_number', i.invoice_number,
        'student_id', i.student_id, 'student_name', trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')),
        'total', i.total_amount, 'status', i.status, 'branch_name', b.name,
        'reason', d.reason, 'requested_by', d.requested_by_email, 'created_at', d.created_at) ORDER BY d.created_at)
      FROM invoice_deletion_requests d LEFT JOIN invoices i ON i.id=d.invoice_id
      LEFT JOIN students s ON s.id=i.student_id LEFT JOIN branches b ON b.id=i.branch_id
      WHERE d.status='pending'), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.access_credit_refund_decide(p_password text, p_id uuid, p_approve boolean, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r invoice_action_requests%ROWTYPE;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO r FROM invoice_action_requests WHERE id=p_id AND action_type='credit_refund' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF (r.request_data->>'hold_id') IS NOT NULL THEN
    DELETE FROM student_credits WHERE id=(r.request_data->>'hold_id')::uuid;
  END IF;
  IF p_approve THEN
    INSERT INTO student_credits(student_id, amount, type, description, created_by)
    VALUES ((r.request_data->>'student_id')::uuid, -abs(coalesce((r.request_data->>'amount')::numeric,0)), 'refund',
            coalesce(nullif(r.request_data->>'reason',''),'Credit refund approved'), coalesce(r.requested_by_email,'access:all'));
  END IF;
  UPDATE invoice_action_requests SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now(), rejection_reason = CASE WHEN p_approve THEN NULL ELSE p_reason END
  WHERE id=p_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_invoice_deletion_decide(p_password text, p_id uuid, p_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d invoice_deletion_requests%ROWTYPE; v_inv invoices%ROWTYPE; v_ids uuid[]; v_terms text[];
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO d FROM invoice_deletion_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF d.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF p_approve THEN
    SELECT * INTO v_inv FROM invoices WHERE id=d.invoice_id FOR UPDATE;
    IF FOUND THEN
      SELECT coalesce(array_agg(id),'{}'), coalesce(array_agg(DISTINCT coalesce(metadata->>'term_id', metadata->'term_ids'->>0)) FILTER (WHERE coalesce(metadata->>'term_id', metadata->'term_ids'->>0) IS NOT NULL),'{}')
        INTO v_ids, v_terms FROM invoice_items WHERE invoice_id=d.invoice_id;
      INSERT INTO security_audit_log(user_email, action, details)
      VALUES ('access:*', 'invoice_deleted_approved', jsonb_build_object('invoice_id',d.invoice_id,'invoice_number',v_inv.invoice_number,'total',v_inv.total_amount,'status',v_inv.status,'request_id',p_id));
      UPDATE invoice_deletion_requests SET status='approved', reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
      DELETE FROM grading_registrations WHERE invoice_item_id = ANY(v_ids);
      IF v_inv.student_id IS NOT NULL AND array_length(v_terms,1) > 0 THEN
        DELETE FROM grading_registrations WHERE student_id=v_inv.student_id AND term_id::text = ANY(v_terms) AND invoice_item_id IS NULL AND result IS NULL;
      END IF;
      DELETE FROM entitlements WHERE source_type='invoice_item' AND source_id::text = ANY(SELECT unnest(v_ids)::text);
      DELETE FROM lesson_bookings WHERE invoice_id=d.invoice_id AND status IN ('booked','requested');
      DELETE FROM payments WHERE invoice_id=d.invoice_id;
      DELETE FROM invoice_items WHERE invoice_id=d.invoice_id;
      DELETE FROM invoices WHERE id=d.invoice_id;
      RETURN;
    END IF;
  END IF;
  UPDATE invoice_deletion_requests SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
END $$;

REVOKE ALL ON FUNCTION public.access_pending_approvals(text) FROM public;
REVOKE ALL ON FUNCTION public.access_credit_refund_decide(text,uuid,boolean,text) FROM public;
REVOKE ALL ON FUNCTION public.access_invoice_deletion_decide(text,uuid,boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.access_pending_approvals(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.access_credit_refund_decide(text,uuid,boolean,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.access_invoice_deletion_decide(text,uuid,boolean) TO anon, authenticated;