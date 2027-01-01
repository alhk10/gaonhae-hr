
CREATE FUNCTION public.access_held_receipts(p_password text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_scope text := public._access_scope_read(p_password);
BEGIN
  IF v_scope IS NULL THEN RAISE EXCEPTION 'Staff password required'; END IF;
  -- Keyed by submission, payment and invoice id, so every list can look a row up.
  RETURN coalesce((SELECT jsonb_object_agg(k, ref) FROM (
    SELECT unnest(ARRAY[p.id::text, p.invoice_id::text]) k, i.branch_id::text branch, p.proof_scan_details->>'duplicate_of' ref
      FROM public.payments p JOIN public.invoices i ON i.id = p.invoice_id
      WHERE p.proof_scan_status = 'duplicate' AND p.proof_scan_details ? 'payment_id_used' AND NOT coalesce(p.is_verified,false) AND coalesce(p.verification_status,'pending') = 'pending'
    UNION ALL SELECT id::text, branch_id::text, proof_scan_details->>'duplicate_of' FROM public.grading_payment_submissions WHERE status = 'pending_verification' AND proof_scan_details ? 'payment_id_used'
    UNION ALL SELECT id::text, branch_id::text, proof_scan_details->>'duplicate_of' FROM public.competition_payment_submissions WHERE status = 'pending_verification' AND proof_scan_details ? 'payment_id_used'
    UNION ALL SELECT id::text, branch_id::text, proof_scan_details->>'duplicate_of' FROM public.seminar_payment_submissions WHERE status = 'pending_verification' AND proof_scan_details ? 'payment_id_used'
    UNION ALL SELECT id::text, branch_id::text, proof_scan_details->>'duplicate_of' FROM public.public_chat_payment_submissions WHERE status = 'pending_verification' AND proof_scan_details ? 'payment_id_used'
    UNION ALL SELECT id::text, branch_id::text, proof_scan_details->>'duplicate_of' FROM public.guards_purchases WHERE sale_status = 'pending_verification' AND proof_scan_details ? 'payment_id_used'
  ) x WHERE k IS NOT NULL AND ref IS NOT NULL AND public._scope_has(v_scope, branch)), '{}'::jsonb);
END $function$;
REVOKE ALL ON FUNCTION public.access_held_receipts(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_held_receipts(text) TO anon, authenticated, service_role;
