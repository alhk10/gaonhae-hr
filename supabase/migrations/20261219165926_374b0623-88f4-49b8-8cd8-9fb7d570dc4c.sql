CREATE OR REPLACE FUNCTION request_private.submit_invoice_deletion(p_password text, p_invoice_id uuid, p_reason text, p_actor text, p_refund boolean)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; v_paid numeric := 0; v_branch text; v_scope text;
BEGIN
  SELECT branch_id INTO v_branch FROM invoices WHERE id = p_invoice_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  v_scope := _access_scope(p_password);
  IF v_scope IS NULL OR (v_scope <> '*' AND NOT _scope_has(v_scope, v_branch)) THEN
    RAISE EXCEPTION 'Not allowed for this branch';
  END IF;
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

REVOKE ALL ON FUNCTION request_private.submit_invoice_deletion(text,uuid,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION request_private.submit_invoice_deletion(text,uuid,text,text,boolean) TO anon, authenticated;