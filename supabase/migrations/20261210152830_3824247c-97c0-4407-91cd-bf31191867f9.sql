CREATE OR REPLACE FUNCTION public.access_extra_approvals(p_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'withdrawals', coalesce((SELECT jsonb_agg(jsonb_build_object('id',w.id,'student_id',w.student_id,'student_name',w.student_name,
        'branch_name',b.name,'requested_by',w.requested_by,'created_at',w.created_at) ORDER BY w.created_at DESC)
      FROM student_withdrawal_requests w LEFT JOIN branches b ON b.id::text=w.branch_id::text WHERE w.status='pending'),'[]'::jsonb),
    'payment_deletions', coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'payment_id',d.payment_id,'reason',d.reason,
        'requested_by',coalesce(d.requested_by_email,d.requested_by::text),'created_at',d.created_at,
        'amount',p.amount,'payment_number',p.payment_number,'payment_method',p.payment_method,
        'invoice_id',i.id,'invoice_number',i.invoice_number,'student_id',i.student_id,
        'student_name',trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')),
        'invoice_total',i.total_amount,'amount_paid',i.amount_paid,'balance_due',i.balance_due) ORDER BY d.created_at DESC)
      FROM payment_deletion_requests d LEFT JOIN payments p ON p.id=d.payment_id
      LEFT JOIN invoices i ON i.id=p.invoice_id LEFT JOIN students s ON s.id=i.student_id WHERE d.status='pending'),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.access_withdrawal_decide(p_password text, p_id uuid, p_approve boolean, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r student_withdrawal_requests%ROWTYPE;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO r FROM student_withdrawal_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF p_approve THEN UPDATE students SET status='withdrawn' WHERE id=r.student_id; END IF;
  UPDATE student_withdrawal_requests SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now(), review_notes=CASE WHEN p_approve THEN NULL ELSE p_reason END WHERE id=p_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_payment_deletion_decide(p_password text, p_id uuid, p_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r payment_deletion_requests%ROWTYPE;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO r FROM payment_deletion_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF p_approve THEN DELETE FROM payments WHERE id=r.payment_id; END IF;
  UPDATE payment_deletion_requests SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
END $$;

REVOKE ALL ON FUNCTION public.access_extra_approvals(text), public.access_withdrawal_decide(text,uuid,boolean,text), public.access_payment_deletion_decide(text,uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_extra_approvals(text), public.access_withdrawal_decide(text,uuid,boolean,text), public.access_payment_deletion_decide(text,uuid,boolean) TO anon, authenticated;