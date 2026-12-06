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
      WHERE r.action_type='adjustment' AND r.status='pending'), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.access_invoice_edit_decide(p_password text, p_id uuid, p_approve boolean, p_reason text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r invoice_action_requests%ROWTYPE; v_items jsonb; v_tot jsonb; it jsonb; v_keep uuid[];
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO r FROM invoice_action_requests WHERE id=p_id AND action_type='adjustment' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF NOT p_approve THEN
    UPDATE invoice_action_requests SET status='rejected', reviewed_by='access:Hp97533488', reviewed_at=now(),
      rejection_reason=coalesce(nullif(p_reason,''),'Rejected') WHERE id=p_id;
    RETURN 'rejected';
  END IF;
  v_items := coalesce(r.request_data->'editItems','[]'::jsonb);
  v_tot := r.request_data->'editTotals';
  IF jsonb_array_length(v_items) = 0 THEN
    IF r.request_data->>'note' IS NULL THEN RAISE EXCEPTION 'Adjustment details are incomplete'; END IF;
    UPDATE invoice_action_requests SET status='approved', reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
    RETURN 'note';
  END IF;
  IF v_tot IS NULL OR r.invoice_id IS NULL THEN RAISE EXCEPTION 'Adjustment details are incomplete'; END IF;
  SELECT coalesce(array_agg((e->>'id')::uuid),'{}') INTO v_keep FROM jsonb_array_elements(v_items) e
    WHERE coalesce((e->>'isNew')::boolean,false) = false AND e->>'id' IS NOT NULL;
  DELETE FROM invoice_items WHERE invoice_id=r.invoice_id AND NOT (id = ANY(v_keep));
  FOR it IN SELECT * FROM jsonb_array_elements(v_items) LOOP
    IF coalesce((it->>'isNew')::boolean,false) THEN
      IF it->>'product_id' IS NOT NULL THEN
        INSERT INTO invoice_items(invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, size_variant, metadata)
        VALUES (r.invoice_id, (it->>'product_id')::uuid, it->>'description', (it->>'quantity')::numeric, (it->>'unit_price')::numeric,
          coalesce((it->>'tax_rate')::numeric,0), coalesce((it->>'tax_amount')::numeric,0), (it->>'total_amount')::numeric,
          nullif(it->>'size_variant',''), nullif(it->'metadata','null'::jsonb));
      END IF;
    ELSE
      UPDATE invoice_items SET product_id=(it->>'product_id')::uuid, description=it->>'description',
        quantity=(it->>'quantity')::numeric, unit_price=(it->>'unit_price')::numeric,
        tax_rate=coalesce((it->>'tax_rate')::numeric,0), tax_amount=coalesce((it->>'tax_amount')::numeric,0),
        total_amount=(it->>'total_amount')::numeric, size_variant=nullif(it->>'size_variant',''),
        metadata=nullif(it->'metadata','null'::jsonb), updated_at=now()
      WHERE id=(it->>'id')::uuid AND invoice_id=r.invoice_id;
    END IF;
  END LOOP;
  UPDATE invoices SET subtotal=coalesce((v_tot->>'subtotal')::numeric,0), tax_amount=coalesce((v_tot->>'tax')::numeric,0),
    total_amount=coalesce((v_tot->>'total')::numeric,0), balance_due=coalesce((v_tot->>'balanceDue')::numeric,0), updated_at=now()
  WHERE id=r.invoice_id;
  PERFORM recalc_invoice_from_payments(r.invoice_id);
  IF coalesce((r.request_data->>'convertOverpaymentToCredit')::boolean,false) THEN
    PERFORM convert_invoice_edit_overpayment_to_credit(r.invoice_id, 'access:Hp97533488');
  END IF;
  UPDATE invoice_action_requests SET status='approved', reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
  RETURN 'applied';
END $$;

REVOKE ALL ON FUNCTION public.access_invoice_edit_decide(text,uuid,boolean,text) FROM public;
GRANT EXECUTE ON FUNCTION public.access_invoice_edit_decide(text,uuid,boolean,text) TO anon, authenticated;