CREATE OR REPLACE FUNCTION public._payment_duplicate_of(p_id uuid, p_amount numeric, p_details jsonb)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT o.payment_number FROM payments o
  WHERE o.id <> p_id AND COALESCE(o.verification_status,'pending') <> 'rejected'
    AND p_details IS NOT NULL AND o.proof_scan_details IS NOT NULL
    AND round(o.amount,2) = round(p_amount,2)
    AND (
      (NULLIF(p_details->>'reference','') IS NOT NULL AND o.proof_scan_details->>'reference' = p_details->>'reference')
      OR (NULLIF(p_details->>'reference','') IS NULL AND NULLIF(o.proof_scan_details->>'reference','') IS NULL
          AND NULLIF(p_details->>'paid_at','') IS NOT NULL AND length(p_details->>'paid_at') > 10
          AND o.proof_scan_details->>'paid_at' = p_details->>'paid_at'
          AND COALESCE(o.proof_scan_details->>'recipient','') = COALESCE(p_details->>'recipient',''))
    )
  ORDER BY o.created_at LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public._payment_duplicate_of(uuid, numeric, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._payments_block_duplicate_autoverify()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_dup text;
BEGIN
  IF NEW.verification_status = 'verified' AND COALESCE(NEW.verified_by,'') = 'auto_scan'
     AND (TG_OP = 'INSERT' OR COALESCE(OLD.verification_status,'pending') <> 'verified') THEN
    v_dup := public._payment_duplicate_of(NEW.id, NEW.amount, NEW.proof_scan_details);
    IF v_dup IS NOT NULL THEN
      NEW.verification_status := 'pending'; NEW.is_verified := false;
      NEW.verified_by := NULL; NEW.verified_at := NULL;
      NEW.proof_scan_status := 'duplicate';
      NEW.proof_scan_details := COALESCE(NEW.proof_scan_details,'{}'::jsonb) || jsonb_build_object('duplicate_of', v_dup);
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_payments_block_duplicate_autoverify ON public.payments;
CREATE TRIGGER trg_payments_block_duplicate_autoverify BEFORE INSERT OR UPDATE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public._payments_block_duplicate_autoverify();