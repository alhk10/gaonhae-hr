ALTER TABLE public.invoice_deletion_requests ADD COLUMN IF NOT EXISTS refund_choice text;
DROP FUNCTION IF EXISTS public.access_invoice_deletion_decide(text,uuid,boolean);
DROP FUNCTION IF EXISTS public.superadmin_invoice_deletion_approve(uuid);
DROP FUNCTION IF EXISTS public._delete_invoice_with_refund(uuid,text,uuid);

CREATE FUNCTION public._delete_invoice_with_refund(p_invoice_id uuid, p_reviewer text, p_request_id uuid DEFAULT NULL, p_refund boolean DEFAULT true)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_inv invoices%ROWTYPE; v_ids uuid[]; v_terms text[]; v_paid numeric := 0; v_credit numeric := 0; v_gp uuid[];
BEGIN
  SELECT * INTO v_inv FROM invoices WHERE id=p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 0; END IF;
  SELECT coalesce(array_agg(id),'{}'), coalesce(array_agg(DISTINCT coalesce(metadata->>'term_id', metadata->'term_ids'->>0)) FILTER (WHERE coalesce(metadata->>'term_id', metadata->'term_ids'->>0) IS NOT NULL),'{}')
    INTO v_ids, v_terms FROM invoice_items WHERE invoice_id=p_invoice_id;
  SELECT coalesce(sum(_payment_counted_amount(p)),0) INTO v_paid FROM payments p
   WHERE p.invoice_id=p_invoice_id AND coalesce(p.verification_status,'pending') <> 'rejected';
  v_credit := CASE WHEN p_refund AND v_inv.student_id IS NOT NULL THEN round(v_paid, 2) ELSE 0 END;
  IF v_credit > 0 AND NOT EXISTS (SELECT 1 FROM student_credits WHERE type='refund' AND reference_id = 'invoice_deleted:'||p_invoice_id::text) THEN
    INSERT INTO student_credits(student_id, amount, type, reference_id, description, created_by)
    VALUES (v_inv.student_id, v_credit, 'refund', 'invoice_deleted:'||p_invoice_id::text,
            'Refund from deleted invoice '||coalesce(v_inv.invoice_number,''), p_reviewer);
  END IF;

  UPDATE grading_payment_submissions SET status='rejected', matched_invoice_id=NULL WHERE matched_invoice_id=p_invoice_id;
  UPDATE competition_payment_submissions SET status='cancelled', matched_invoice_id=NULL WHERE matched_invoice_id=p_invoice_id;
  UPDATE seminar_payment_submissions SET status='cancelled', matched_invoice_id=NULL WHERE matched_invoice_id=p_invoice_id;
  UPDATE studio_rental_submissions SET status='cancelled', invoice_id=NULL WHERE invoice_id=p_invoice_id;
  SELECT coalesce(array_agg(id),'{}') INTO v_gp FROM guards_purchases WHERE invoice_id=p_invoice_id;
  UPDATE guards_purchases SET sale_status='cancelled', invoice_id=NULL WHERE id = ANY(v_gp);

  INSERT INTO inventory_movements(product_id, location_id, size_variant, movement_type, quantity_delta, reference_type, reference_id, reason, notes, movement_date, created_by)
  SELECT m.product_id, m.location_id, m.size_variant, m.movement_type, -m.quantity_delta, m.reference_type, m.reference_id,
         'invoice_deleted', 'Stock returned: deleted invoice '||coalesce(v_inv.invoice_number,''), now(), p_reviewer
    FROM inventory_movements m
   WHERE m.quantity_delta < 0
     AND m.reference_id::text = ANY (ARRAY[p_invoice_id::text] || v_ids::text[] || v_gp::text[])
     AND coalesce(m.reason,'') <> 'invoice_deleted';

  INSERT INTO security_audit_log(user_email, action, details)
  VALUES (p_reviewer, 'invoice_deleted_approved', jsonb_build_object('invoice_id',p_invoice_id,'invoice_number',v_inv.invoice_number,'total',v_inv.total_amount,'status',v_inv.status,'paid',v_paid,'refund',p_refund,'credit',v_credit,'request_id',p_request_id));

  IF p_request_id IS NOT NULL THEN
    UPDATE invoice_deletion_requests SET status='approved', reviewed_by=p_reviewer, reviewed_at=now(),
      invoice_number=v_inv.invoice_number, invoice_total=v_inv.total_amount, credit_amount=v_credit,
      refund_choice=CASE WHEN p_refund THEN 'credit' ELSE 'none' END WHERE id=p_request_id;
  END IF;
  UPDATE invoice_deletion_requests SET invoice_number=v_inv.invoice_number, invoice_total=v_inv.total_amount WHERE invoice_id=p_invoice_id AND invoice_number IS NULL;

  DELETE FROM grading_registrations WHERE invoice_item_id = ANY(v_ids);
  IF v_inv.student_id IS NOT NULL AND array_length(v_terms,1) > 0 THEN
    DELETE FROM grading_registrations WHERE student_id=v_inv.student_id AND term_id::text = ANY(v_terms) AND invoice_item_id IS NULL AND result IS NULL;
  END IF;
  DELETE FROM entitlements WHERE source_type='invoice_item' AND source_id::text = ANY(SELECT unnest(v_ids)::text);
  DELETE FROM lesson_bookings WHERE invoice_id=p_invoice_id AND status IN ('booked','requested');
  DELETE FROM payments WHERE invoice_id=p_invoice_id;
  DELETE FROM invoice_items WHERE invoice_id=p_invoice_id;
  DELETE FROM invoices WHERE id=p_invoice_id;
  RETURN v_credit;
END $function$;
REVOKE ALL ON FUNCTION public._delete_invoice_with_refund(uuid,text,uuid,boolean) FROM public, anon, authenticated;

CREATE FUNCTION public.access_invoice_deletion_decide(p_password text, p_id uuid, p_approve boolean, p_refund boolean DEFAULT true)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE d invoice_deletion_requests%ROWTYPE;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO d FROM invoice_deletion_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF d.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF p_approve AND d.invoice_id IS NOT NULL THEN
    PERFORM _delete_invoice_with_refund(d.invoice_id, 'access:Hp97533488', p_id, p_refund);
  END IF;
  UPDATE invoice_deletion_requests SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
END $$;
GRANT EXECUTE ON FUNCTION public.access_invoice_deletion_decide(text,uuid,boolean,boolean) TO anon, authenticated;

CREATE FUNCTION public.superadmin_invoice_deletion_approve(p_id uuid, p_refund boolean DEFAULT true)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE d invoice_deletion_requests%ROWTYPE; v numeric := 0; v_email text;
BEGIN
  IF NOT is_superadmin() THEN RAISE EXCEPTION 'Superadmin required'; END IF;
  SELECT email INTO v_email FROM auth.users WHERE id=auth.uid();
  SELECT * INTO d FROM invoice_deletion_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF d.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF d.invoice_id IS NOT NULL THEN v := _delete_invoice_with_refund(d.invoice_id, coalesce(v_email,'superadmin'), p_id, p_refund); END IF;
  UPDATE invoice_deletion_requests SET status='approved', reviewed_by=coalesce(v_email,'superadmin'), reviewed_at=now() WHERE id=p_id;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.superadmin_invoice_deletion_approve(uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_invoice_deletion_approve(uuid,boolean) TO authenticated;

CREATE FUNCTION public.invoice_deletion_paid_amount(p_id uuid, p_password text DEFAULT NULL)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v numeric;
BEGIN
  IF NOT (is_superadmin() OR (p_password IS NOT NULL AND _access_scope(p_password) = '*')) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT coalesce(round(sum(_payment_counted_amount(p)),2),0) INTO v
    FROM invoice_deletion_requests d JOIN payments p ON p.invoice_id = d.invoice_id
   WHERE d.id = p_id AND coalesce(p.verification_status,'pending') <> 'rejected';
  RETURN coalesce(v,0);
END $$;
REVOKE ALL ON FUNCTION public.invoice_deletion_paid_amount(uuid,text) FROM public;
GRANT EXECUTE ON FUNCTION public.invoice_deletion_paid_amount(uuid,text) TO anon, authenticated;