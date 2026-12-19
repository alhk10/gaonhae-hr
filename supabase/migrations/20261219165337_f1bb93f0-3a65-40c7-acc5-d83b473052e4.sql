ALTER TABLE public.invoice_deletion_requests
  ADD COLUMN requested_refund_choice text;

ALTER TABLE public.invoice_deletion_requests
  ADD CONSTRAINT invoice_deletion_requests_requested_refund_choice_check
  CHECK (requested_refund_choice IS NULL OR requested_refund_choice IN ('credit', 'none'));

DROP FUNCTION public.submit_access_invoice_deletion_request(uuid,text,text);

CREATE FUNCTION public.submit_access_invoice_deletion_request(p_invoice_id uuid, p_reason text, p_actor text DEFAULT NULL, p_refund boolean DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; v_paid numeric := 0;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM invoices WHERE id = p_invoice_id) THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF COALESCE(btrim(p_reason),'') = '' THEN RAISE EXCEPTION 'A reason is required'; END IF;
  IF EXISTS (SELECT 1 FROM invoice_deletion_requests WHERE invoice_id = p_invoice_id AND status='pending') THEN
    RAISE EXCEPTION 'A delete request is already pending for this invoice';
  END IF;
  SELECT coalesce(sum(_payment_counted_amount(p)),0) INTO v_paid FROM payments p
   WHERE p.invoice_id=p_invoice_id AND coalesce(p.verification_status,'pending') <> 'rejected';
  IF v_paid > 0 AND p_refund IS NULL THEN
    RAISE EXCEPTION 'Choose refund as student credits or no refund';
  END IF;
  INSERT INTO invoice_deletion_requests(invoice_id, requested_by, requested_by_email, reason, status, requested_refund_choice)
  VALUES (
    p_invoice_id,
    COALESCE(auth.uid()::text, 'access'),
    COALESCE(NULLIF(p_actor,''), 'access portal'),
    left(btrim(p_reason), 500),
    'pending',
    CASE WHEN v_paid > 0 AND p_refund IS NOT NULL THEN CASE WHEN p_refund THEN 'credit' ELSE 'none' END ELSE NULL END
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END $function$;

REVOKE EXECUTE ON FUNCTION public.submit_access_invoice_deletion_request(uuid,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_access_invoice_deletion_request(uuid,text,text,boolean) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.access_invoice_deletion_decide(p_password text, p_id uuid, p_approve boolean, p_refund boolean DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE d invoice_deletion_requests%ROWTYPE; v_refund boolean;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO d FROM invoice_deletion_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF d.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  v_refund := coalesce(p_refund, CASE d.requested_refund_choice WHEN 'credit' THEN true WHEN 'none' THEN false ELSE NULL END, true);
  IF p_approve AND d.invoice_id IS NOT NULL THEN
    PERFORM _delete_invoice_with_refund(d.invoice_id, 'access:Hp97533488', p_id, v_refund);
  END IF;
  UPDATE invoice_deletion_requests SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
END $function$;

CREATE OR REPLACE FUNCTION public.superadmin_invoice_deletion_approve(p_id uuid, p_refund boolean DEFAULT NULL)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE d invoice_deletion_requests%ROWTYPE; v numeric := 0; v_email text; v_refund boolean;
BEGIN
  SELECT email INTO v_email FROM auth.users WHERE id=auth.uid();
  IF v_email IS NULL OR NOT is_superadmin(v_email) THEN RAISE EXCEPTION 'Superadmin required'; END IF;
  SELECT * INTO d FROM invoice_deletion_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF d.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  v_refund := coalesce(p_refund, CASE d.requested_refund_choice WHEN 'credit' THEN true WHEN 'none' THEN false ELSE NULL END, true);
  IF d.invoice_id IS NOT NULL THEN v := _delete_invoice_with_refund(d.invoice_id, v_email, p_id, v_refund); END IF;
  UPDATE invoice_deletion_requests SET status='approved', reviewed_by=v_email, reviewed_at=now() WHERE id=p_id;
  RETURN v;
END $function$;

CREATE OR REPLACE FUNCTION public.access_pending_approvals(p_password text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
        'total', i.total_amount,
        'paid', coalesce((SELECT sum(_payment_counted_amount(p)) FROM payments p WHERE p.invoice_id=i.id AND coalesce(p.verification_status,'pending') <> 'rejected'),0),
        'status', i.status, 'branch_name', b.name,
        'reason', d.reason, 'requested_refund_choice', d.requested_refund_choice,
        'requested_by', d.requested_by_email, 'created_at', d.created_at) ORDER BY d.created_at)
      FROM invoice_deletion_requests d LEFT JOIN invoices i ON i.id=d.invoice_id
      LEFT JOIN students s ON s.id=i.student_id LEFT JOIN branches b ON b.id=i.branch_id
      WHERE d.status='pending'), '[]'::jsonb),
    'edits', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'invoice_id', r.invoice_id, 'invoice_number', i.invoice_number,
        'student_id', i.student_id, 'student_name', coalesce(nullif(r.student_name,''), trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,''))),
        'old_total', i.total_amount, 'new_total', (r.request_data->'editTotals'->>'total')::numeric,
        'item_count', jsonb_array_length(coalesce(r.request_data->'editItems','[]'::jsonb)),
        'note', coalesce(r.request_data->>'note', r.request_data->>'reason'),
        'requested_by', r.requested_by_email, 'created_at', r.created_at) ORDER BY r.created_at)
      FROM invoice_action_requests r LEFT JOIN invoices i ON i.id=r.invoice_id
      LEFT JOIN students s ON s.id=i.student_id
      WHERE r.action_type='adjustment' AND r.status='pending'), '[]'::jsonb),
    'item_refunds', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', r.id, 'invoice_id', r.invoice_id, 'invoice_number', coalesce(r.invoice_number, i.invoice_number),
        'student_id', i.student_id, 'student_name', coalesce(nullif(r.student_name,''), trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,''))),
        'items', (SELECT string_agg(coalesce(x.description,'Item'), ', ') FROM invoice_items x
                   WHERE x.id::text IN (SELECT jsonb_array_elements_text(coalesce(r.request_data->'item_ids', jsonb_build_array(r.request_data->>'item_id'))))),
        'reason', r.request_data->>'reason',
        'requested_by', r.requested_by_email, 'created_at', r.created_at) ORDER BY r.created_at)
      FROM invoice_action_requests r LEFT JOIN invoices i ON i.id=r.invoice_id
      LEFT JOIN students s ON s.id=i.student_id
      WHERE r.action_type='item_refund' AND r.status='pending'), '[]'::jsonb),
    'discounts', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', d.id, 'student_id', d.invoice_data->>'student_id', 'student_name', d.student_name, 'branch_name', d.branch_name,
        'item_count', d.item_count, 'total', d.total_amount, 'discount', d.total_discount, 'reason', d.approval_reason,
        'items', (SELECT string_agg(coalesce(e->>'description','Item'), ', ') FROM jsonb_array_elements(coalesce(d.invoice_data->'items','[]'::jsonb)) e),
        'requested_by', d.requested_by_email, 'created_at', d.created_at) ORDER BY d.created_at)
      FROM invoice_discount_approvals d WHERE d.status='pending'), '[]'::jsonb));
END $function$;