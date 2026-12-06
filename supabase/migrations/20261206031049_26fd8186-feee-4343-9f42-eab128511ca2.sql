CREATE OR REPLACE FUNCTION public.invoice_deletion_paid_amount(p_id uuid, p_password text DEFAULT NULL)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v numeric; v_email text;
BEGIN
  IF NOT (p_password IS NOT NULL AND _access_scope(p_password) IS NOT DISTINCT FROM '*') THEN
    SELECT email INTO v_email FROM auth.users WHERE id=auth.uid();
    IF v_email IS NULL OR NOT is_superadmin(v_email) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;
  SELECT coalesce(round(sum(_payment_counted_amount(p)),2),0) INTO v
    FROM invoice_deletion_requests d JOIN payments p ON p.invoice_id = d.invoice_id
   WHERE d.id = p_id AND coalesce(p.verification_status,'pending') <> 'rejected';
  RETURN coalesce(v,0);
END $$;

CREATE OR REPLACE FUNCTION public.superadmin_invoice_deletion_approve(p_id uuid, p_refund boolean DEFAULT true)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE d invoice_deletion_requests%ROWTYPE; v numeric := 0; v_email text;
BEGIN
  SELECT email INTO v_email FROM auth.users WHERE id=auth.uid();
  IF v_email IS NULL OR NOT is_superadmin(v_email) THEN RAISE EXCEPTION 'Superadmin required'; END IF;
  SELECT * INTO d FROM invoice_deletion_requests WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF d.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed'; END IF;
  IF d.invoice_id IS NOT NULL THEN v := _delete_invoice_with_refund(d.invoice_id, v_email, p_id, p_refund); END IF;
  UPDATE invoice_deletion_requests SET status='approved', reviewed_by=v_email, reviewed_at=now() WHERE id=p_id;
  RETURN v;
END $$;