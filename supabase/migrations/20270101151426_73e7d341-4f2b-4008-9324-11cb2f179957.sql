
ALTER TABLE public.invoice_templates ADD COLUMN IF NOT EXISTS paynow_uen text, ADD COLUMN IF NOT EXISTS paynow_name text;
UPDATE public.invoice_templates SET paynow_uen = 'T18LL1687K', paynow_name = 'GAONHAE TAEKWONDO LLP'
 WHERE upper(country) IN ('SG','SINGAPORE') AND is_active AND paynow_uen IS NULL;

CREATE TABLE public.payment_references (
  reference text PRIMARY KEY,
  client_ref text NOT NULL UNIQUE,
  branch_id text,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  amount numeric(12,2),
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  claim_key text,
  claim_proof text
);
GRANT ALL ON public.payment_references TO service_role;
ALTER TABLE public.payment_references ENABLE ROW LEVEL SECURITY;
CREATE INDEX payment_references_invoice_idx ON public.payment_references(invoice_id) WHERE invoice_id IS NOT NULL;
COMMENT ON TABLE public.payment_references IS 'Payment IDs reserved when a PayNow QR is shown. Accessed only through security definer functions.';

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS transfer_reference text;
CREATE INDEX IF NOT EXISTS payments_transfer_reference_idx ON public.payments(transfer_reference) WHERE transfer_reference IS NOT NULL;
CREATE INDEX IF NOT EXISTS payments_scan_amount_idx ON public.payments(proof_scan_amount) WHERE proof_scan_amount IS NOT NULL;

CREATE OR REPLACE FUNCTION public.generate_payment_number() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  current_period text := to_char(now(), 'YYYYMM');
  next_number integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('payment-number-' || current_period));
  SELECT COALESCE(MAX(COALESCE(NULLIF(substring(n from '[0-9]+$'), '')::integer, 0)), 0) + 1
    INTO next_number
    FROM (SELECT payment_number n FROM public.payments WHERE payment_number LIKE 'PAY-' || current_period || '-%'
          UNION ALL
          SELECT reference FROM public.payment_references WHERE reference LIKE 'PAY-' || current_period || '-%') x;
  RETURN format('PAY-%s-%s', current_period, lpad(next_number::text, 4, '0'));
END; $function$;

-- Payment ID printed on a receipt, however the bank spaced it.
CREATE OR REPLACE FUNCTION public._scan_payment_id(p_details jsonb) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $function$
  SELECT 'PAY-' || m[1] || '-' || m[2]
  FROM (SELECT regexp_match(upper(coalesce(p_details->>'payment_id','') || ' | ' || coalesce(p_details->>'reference','')),
          'PAY[^A-Z0-9|]{0,3}(20[0-9]{4})[^A-Z0-9|]{0,3}([0-9]{4,6})(?![0-9])') m) x
  WHERE m IS NOT NULL
$function$;

-- The checkout a payment came from: its own client ref, its submission's, or its /hello invoice's.
CREATE OR REPLACE FUNCTION public._payment_checkout_key(p_client_ref text, p_reference text, p_invoice_id uuid, p_created_by text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT coalesce(
    nullif(split_part(coalesce(p_client_ref,''), ':', 1), ''),
    (SELECT nullif(split_part(x.client_ref, ':', 1), '') FROM (
       SELECT client_ref FROM public.grading_payment_submissions WHERE reference_number = p_reference
       UNION ALL SELECT client_ref FROM public.competition_payment_submissions WHERE reference_number = p_reference
       UNION ALL SELECT client_ref FROM public.seminar_payment_submissions WHERE reference_number = p_reference
       UNION ALL SELECT client_ref FROM public.guards_purchases WHERE reference_number = p_reference
       UNION ALL SELECT client_ref FROM public.studio_rental_submissions WHERE reference_number = p_reference
       UNION ALL SELECT client_ref FROM public.public_chat_payment_submissions WHERE reference_number = p_reference
     ) x WHERE x.client_ref IS NOT NULL LIMIT 1),
    (SELECT substring(i.internal_notes from 'client_ref=([^;]+);') FROM public.invoices i
      WHERE i.id = p_invoice_id AND i.created_by = 'public_hello_chat' AND p_created_by = 'public_hello_chat'))
$function$;

-- Saves a payment under the ID reserved when its QR was shown. Always set here, never by the caller.
CREATE OR REPLACE FUNCTION public._payment_use_reserved_reference() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_key text; r public.payment_references%ROWTYPE;
BEGIN
  NEW.transfer_reference := NULL;
  IF NEW.payment_method IN ('credit','cash') THEN RETURN NEW; END IF;
  v_key := public._payment_checkout_key(NEW.client_ref, NEW.reference_number, NEW.invoice_id, NEW.created_by);
  IF v_key IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO r FROM public.payment_references WHERE client_ref = v_key FOR UPDATE;
  IF NOT FOUND OR (r.claim_key IS NOT NULL AND r.claim_key <> v_key) THEN RETURN NEW; END IF;
  NEW.transfer_reference := r.reference;
  IF r.used_at IS NULL THEN
    NEW.payment_number := r.reference;
    UPDATE public.payment_references SET used_at = now(), claim_key = v_key,
      claim_proof = coalesce(claim_proof, nullif(NEW.proof_of_payment_url,'')) WHERE reference = r.reference;
  END IF;
  RETURN NEW;
END; $function$;
CREATE TRIGGER set_payment_reference_on_insert BEFORE INSERT ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public._payment_use_reserved_reference();

-- Returns the payment ID on the receipt when another live payment already uses it; otherwise claims it.
CREATE OR REPLACE FUNCTION public._claim_payment_reference(p_details jsonb, p_key text, p_proof text, p_payment_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_id text := public._scan_payment_id(p_details); r public.payment_references%ROWTYPE;
  v_key text := coalesce(nullif(p_key,''), 'proof:' || nullif(p_proof,''), 'pay:' || p_payment_id::text);
BEGIN
  IF v_id IS NULL OR v_key IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO r FROM public.payment_references WHERE reference = v_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF r.claim_key = v_key OR (nullif(p_proof,'') IS NOT NULL AND r.claim_proof = p_proof) THEN RETURN NULL; END IF;
  IF r.claim_key IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.payments p WHERE (p.payment_number = v_id OR p.transfer_reference = v_id)
      AND p.id IS DISTINCT FROM p_payment_id AND coalesce(p.verification_status,'pending') <> 'rejected')
    OR EXISTS (SELECT 1 FROM public.grading_payment_submissions s WHERE split_part(s.client_ref,':',1) = r.claim_key AND s.status <> 'rejected')
    OR EXISTS (SELECT 1 FROM public.competition_payment_submissions s WHERE split_part(s.client_ref,':',1) = r.claim_key AND s.status <> 'rejected')
    OR EXISTS (SELECT 1 FROM public.seminar_payment_submissions s WHERE split_part(s.client_ref,':',1) = r.claim_key AND s.status <> 'rejected')
    OR EXISTS (SELECT 1 FROM public.guards_purchases s WHERE split_part(s.client_ref,':',1) = r.claim_key AND s.sale_status <> 'rejected')
    OR EXISTS (SELECT 1 FROM public.public_chat_payment_submissions s WHERE split_part(s.client_ref,':',1) = r.claim_key AND s.status <> 'rejected'))
  THEN RETURN v_id; END IF;
  UPDATE public.payment_references SET claim_key = v_key, claim_proof = nullif(p_proof,''), used_at = coalesce(used_at, now()) WHERE reference = v_id;
  RETURN NULL;
END; $function$;

CREATE OR REPLACE FUNCTION public._payments_block_duplicate_autoverify() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_dup text; v_used text;
BEGIN
  IF NEW.verification_status = 'verified' AND COALESCE(NEW.verified_by,'') = 'auto_scan'
     AND (TG_OP = 'INSERT' OR COALESCE(OLD.verification_status,'pending') <> 'verified') THEN
    v_dup := public._payment_duplicate_of(NEW.id, NEW.amount, NEW.proof_scan_details);
    IF v_dup IS NULL AND NEW.payment_method NOT IN ('credit','cash') THEN
      v_used := public._claim_payment_reference(NEW.proof_scan_details,
        public._payment_checkout_key(NEW.client_ref, NEW.reference_number, NEW.invoice_id, NEW.created_by), NEW.proof_of_payment_url, NEW.id);
      IF v_used IS NULL AND NEW.transfer_reference IS NULL THEN
        SELECT reference INTO NEW.transfer_reference FROM public.payment_references WHERE reference = public._scan_payment_id(NEW.proof_scan_details);
      END IF;
    END IF;
    IF v_dup IS NOT NULL OR v_used IS NOT NULL THEN
      NEW.verification_status := 'pending'; NEW.is_verified := false;
      NEW.verified_by := NULL; NEW.verified_at := NULL;
      NEW.proof_scan_status := 'duplicate';
      NEW.proof_scan_details := COALESCE(NEW.proof_scan_details,'{}'::jsonb) || jsonb_build_object('duplicate_of', coalesce(v_dup, v_used))
        || CASE WHEN v_used IS NOT NULL THEN jsonb_build_object('payment_id_used', true) ELSE '{}'::jsonb END;
    END IF;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public._auto_verify_scanned_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_amount numeric; v_used text;
BEGIN
  IF NEW.proof_scan_status IS DISTINCT FROM 'match' OR NEW.proof_scan_amount IS NULL
     OR NEW.matched_student_id IS NULL
     OR lower(COALESCE(NEW.payment_method, '')) IN ('cash', 'credit') THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'guards_purchases' THEN
    IF COALESCE(NEW.sale_status, '') <> 'pending_verification' OR NEW.proof_url IS NULL THEN RETURN NEW; END IF;
    v_amount := NEW.total;
  ELSE
    IF COALESCE(NEW.status, '') <> 'pending_verification' THEN RETURN NEW; END IF;
    v_amount := NEW.amount;
  END IF;
  IF v_amount IS NULL OR round(NEW.proof_scan_amount * 100) <> round(v_amount * 100) THEN
    RETURN NEW;
  END IF;
  v_used := public._claim_payment_reference(NEW.proof_scan_details, split_part(coalesce(NEW.client_ref,''),':',1), NEW.proof_url, NULL);
  IF v_used IS NOT NULL THEN
    NEW.proof_scan_details := COALESCE(NEW.proof_scan_details,'{}'::jsonb) || jsonb_build_object('duplicate_of', v_used, 'payment_id_used', true);
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'guards_purchases' THEN
    NEW.sale_status := 'verified';
  ELSE
    NEW.status := 'verified';
    NEW.reviewed_by := 'auto_scan';
    NEW.reviewed_at := now();
  END IF;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public._paynow_settings(p_branch_id text) RETURNS TABLE(uen text, account_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT upper(regexp_replace(t.paynow_uen, '\s', '', 'g')), coalesce(nullif(trim(t.paynow_name),''), 'NA')
  FROM public.branches b
  JOIN public.invoice_templates t ON t.is_active AND upper(t.country) IN ('SG','SINGAPORE') AND (t.branch_id = b.id OR t.branch_id IS NULL)
  WHERE b.id = p_branch_id AND lower(trim(coalesce(b.country,''))) IN ('singapore','sg')
  ORDER BY (t.branch_id IS NOT NULL) DESC, t.updated_at DESC NULLS LAST LIMIT 1
$function$;

CREATE OR REPLACE FUNCTION public.reserve_payment_reference(p_client_ref text, p_branch_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE s record; v_ref text;
BEGIN
  IF p_client_ref IS NULL OR p_client_ref !~ '^[A-Za-z0-9_-]{8,100}$' THEN RAISE EXCEPTION 'Invalid checkout reference'; END IF;
  SELECT * INTO s FROM public._paynow_settings(p_branch_id);
  IF NOT FOUND OR coalesce(s.uen,'') = '' THEN RETURN NULL; END IF;
  SELECT reference INTO v_ref FROM public.payment_references WHERE client_ref = p_client_ref;
  IF v_ref IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('payment-reference:' || p_client_ref, 0));
    INSERT INTO public.payment_references(reference, client_ref, branch_id)
      SELECT public.generate_payment_number(), p_client_ref, p_branch_id
      WHERE NOT EXISTS (SELECT 1 FROM public.payment_references WHERE client_ref = p_client_ref);
    SELECT reference INTO v_ref FROM public.payment_references WHERE client_ref = p_client_ref;
  END IF;
  RETURN jsonb_build_object('reference', v_ref, 'uen', s.uen, 'name', s.account_name);
END; $function$;

-- Payment ID for an invoice PDF: one unused ID per invoice and balance.
CREATE OR REPLACE FUNCTION public.reserve_invoice_payment_reference(p_invoice_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE i record; s record; v_ref text;
BEGIN
  SELECT id, branch_id, status, round(coalesce(balance_due,0),2) bal INTO i FROM public.invoices WHERE id = p_invoice_id;
  IF NOT FOUND OR i.bal <= 0 OR coalesce(i.status,'') IN ('cancelled','void','refunded') THEN RETURN NULL; END IF;
  SELECT * INTO s FROM public._paynow_settings(i.branch_id);
  IF NOT FOUND OR coalesce(s.uen,'') = '' THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('payment-reference-invoice:' || p_invoice_id::text, 0));
  SELECT reference INTO v_ref FROM public.payment_references
   WHERE invoice_id = p_invoice_id AND amount = i.bal AND used_at IS NULL ORDER BY created_at DESC LIMIT 1;
  IF v_ref IS NULL THEN
    INSERT INTO public.payment_references(reference, client_ref, branch_id, invoice_id, amount)
    VALUES (public.generate_payment_number(), 'invoice-' || gen_random_uuid()::text, i.branch_id, p_invoice_id, i.bal)
    RETURNING reference INTO v_ref;
  END IF;
  RETURN jsonb_build_object('reference', v_ref, 'uen', s.uen, 'name', s.account_name, 'amount', i.bal);
END; $function$;

-- /hello returns the number the payment was really saved under.
DO $patch$
DECLARE v_def text; v_new text; v_old text := 'RETURN QUERY SELECT v_invoice_id, v_invoice_number, v_payment_number;';
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'submit_public_chat_invoice';
  v_new := replace(v_def, v_old, 'SELECT p.payment_number INTO v_payment_number FROM public.payments p WHERE p.invoice_id = v_invoice_id ORDER BY (p.payment_method <> ''credit'') DESC, p.created_at DESC LIMIT 1;' || E'\n  ' || v_old);
  IF v_new = v_def THEN RAISE EXCEPTION 'submit_public_chat_invoice not patched'; END IF;
  EXECUTE v_new;
END $patch$;

REVOKE ALL ON FUNCTION public._scan_payment_id(jsonb), public._payment_checkout_key(text,text,uuid,text), public._payment_use_reserved_reference(),
  public._claim_payment_reference(jsonb,text,text,uuid), public._paynow_settings(text), public.reserve_payment_reference(text,text),
  public.reserve_invoice_payment_reference(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_payment_reference(text,text), public.reserve_invoice_payment_reference(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public._scan_payment_id(jsonb) TO service_role;
