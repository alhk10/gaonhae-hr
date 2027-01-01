
-- A claimed ID keeps its number until its own payment takes it.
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
  IF r.used_at IS NULL THEN NEW.payment_number := r.reference; END IF;
  UPDATE public.payment_references SET used_at = coalesce(used_at, now()), claim_key = v_key,
    claim_proof = coalesce(claim_proof, nullif(NEW.proof_of_payment_url,'')) WHERE reference = r.reference;
  RETURN NEW;
END; $function$;

DO $patch$
DECLARE v_def text; v_new text;
BEGIN
  v_def := pg_get_functiondef('public._claim_payment_reference(jsonb,text,text,uuid)'::regprocedure);
  v_new := replace(v_def, ', used_at = coalesce(used_at, now()) WHERE', ' WHERE');
  IF v_new = v_def THEN RAISE EXCEPTION 'claim not patched'; END IF; EXECUTE v_new;
  v_def := pg_get_functiondef('public.reserve_invoice_payment_reference(uuid)'::regprocedure);
  v_new := replace(v_def, 'AND used_at IS NULL ORDER', 'AND used_at IS NULL AND claim_key IS NULL ORDER');
  IF v_new = v_def THEN RAISE EXCEPTION 'invoice reserve not patched'; END IF; EXECUTE v_new;
END $patch$;

ALTER TABLE public.bank_transactions ADD COLUMN IF NOT EXISTS no_auto_match boolean NOT NULL DEFAULT false;

-- Receipt time in Singapore. Times without an offset are already local; date-only values are ignored.
CREATE OR REPLACE FUNCTION public._paid_at_sgt(p text) RETURNS timestamp
LANGUAGE plpgsql STABLE SET search_path TO 'public' AS $function$
BEGIN
  IF p IS NULL OR p !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}' THEN RETURN NULL; END IF;
  IF p ~ '\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$' THEN RETURN (p::timestamptz AT TIME ZONE 'Asia/Singapore'); END IF;
  RETURN left(replace(p,'T',' '),16)::timestamp;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END; $function$;

-- Payments (grouped by receipt) whose receipt fits one bank transfer: same cents, plus time within 3 minutes or the bank reference.
CREATE OR REPLACE FUNCTION public._bank_receipt_groups(p_txn_id uuid)
RETURNS TABLE(group_key text, payment_ids uuid[], recorded numeric, scanned numeric, all_verified boolean, on_hold boolean, any_linked boolean, ref_match boolean, time_match boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  WITH t AS (SELECT * FROM public.bank_transactions WHERE id = p_txn_id),
  s AS (
    SELECT x.proof_url, x.proof_scan_details d FROM t, LATERAL (
      SELECT proof_url, proof_scan_details, proof_scan_amount FROM public.grading_payment_submissions
      UNION ALL SELECT proof_url, proof_scan_details, proof_scan_amount FROM public.competition_payment_submissions
      UNION ALL SELECT proof_url, proof_scan_details, proof_scan_amount FROM public.seminar_payment_submissions
      UNION ALL SELECT proof_url, proof_scan_details, proof_scan_amount FROM public.guards_purchases
      UNION ALL SELECT proof_url, proof_scan_details, proof_scan_amount FROM public.public_chat_payment_submissions
    ) x WHERE x.proof_scan_amount = t.amount AND nullif(x.proof_url,'') IS NOT NULL),
  hits AS (
    SELECT p.id, nullif(p.proof_of_payment_url,'') url, p.proof_scan_details d FROM public.payments p, t WHERE p.proof_scan_amount = t.amount
    UNION ALL
    SELECT p.id, p.proof_of_payment_url, s.d FROM s JOIN public.payments p ON p.proof_of_payment_url = s.proof_url WHERE p.proof_scan_amount IS NULL),
  g AS (
    SELECT coalesce(h.url, h.id::text) k, min(h.url) url, min(h.id::text)::uuid one_id,
      bool_or(public._bank_ref_match(t.txn_ref, h.d->>'reference')) rm,
      bool_or(coalesce(abs(extract(epoch FROM (public._paid_at_sgt(h.d->>'paid_at') - (t.received_at AT TIME ZONE 'Asia/Singapore')))) <= 180, false)) tm
    FROM hits h, t GROUP BY 1)
  SELECT g.k, array_agg(p.id ORDER BY p.created_at, p.id), sum(p.amount), max(t.amount),
    bool_and(coalesce(p.is_verified,false)),
    bool_or(NOT coalesce(p.is_verified,false) AND coalesce(p.proof_scan_status,'') IN ('duplicate','mismatch')),
    bool_or(EXISTS (SELECT 1 FROM public.bank_transaction_payments l WHERE l.payment_id = p.id)), g.rm, g.tm
  FROM g CROSS JOIN t
  JOIN public.payments p ON (g.url IS NOT NULL AND p.proof_of_payment_url = g.url) OR (g.url IS NULL AND p.id = g.one_id)
  JOIN public.invoices i ON i.id = p.invoice_id
  JOIN public.branches b ON b.id = i.branch_id AND lower(coalesce(b.country,'')) LIKE 'sing%'
  WHERE (g.rm OR g.tm) AND p.payment_method NOT IN ('cash','credit') AND p.amount > 0 AND coalesce(p.verification_status,'pending') <> 'rejected'
  GROUP BY g.k, g.rm, g.tm
$function$;

DROP FUNCTION public._bank_txn_candidates(uuid);
CREATE FUNCTION public._bank_txn_candidates(p_txn_id uuid)
RETURNS TABLE(payment_id uuid, invoice_id uuid, invoice_number text, student_id uuid, student_name text, branch_id text, amount numeric, payment_date date, proof_ref text, ref_match boolean, name_match boolean, shortage boolean, exact_amount boolean, payer_known boolean, payment_number text, verified boolean, time_match boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT p.id, i.id, i.invoice_number, i.student_id,
         coalesce(nullif(trim(coalesce(s.first_name,'') || ' ' || coalesce(s.last_name,'')),''), i.customer_name), i.branch_id, p.amount, p.payment_date,
         coalesce(p.proof_scan_details->>'reference', p.reference_number),
         public._bank_ref_match(t.txn_ref, p.proof_scan_details->>'reference') OR public._bank_ref_match(t.txn_ref, p.reference_number),
         (t.payer_name IS NOT NULL AND (
           (coalesce(s.last_name,'') <> '' AND upper(t.payer_name) LIKE '%' || upper(s.last_name) || '%')
           OR (coalesce(s.emergency_contact_name,'') <> '' AND upper(t.payer_name) LIKE '%' || upper(s.emergency_contact_name) || '%')
           OR (coalesce(i.customer_name,'') <> '' AND upper(t.payer_name) LIKE '%' || upper(i.customer_name) || '%'))),
         NOT coalesce(p.is_verified,false) AND coalesce(p.proof_scan_status,'') = 'mismatch',
         round(p.amount*100) = round(t.amount*100),
         EXISTS (SELECT 1 FROM public.bank_payer_aliases a WHERE a.student_id = i.student_id AND a.payer_name = public._bank_norm_payer(t.payer_name)),
         coalesce(p.transfer_reference, p.payment_number),
         coalesce(p.is_verified,false),
         coalesce(abs(extract(epoch FROM (public._paid_at_sgt(p.proof_scan_details->>'paid_at') - (t.received_at AT TIME ZONE 'Asia/Singapore')))) <= 180, false)
  FROM public.bank_transactions t
  JOIN public.payments p ON p.amount > 0 AND p.payment_method NOT IN ('cash','credit')
    AND p.payment_date BETWEEN ((t.received_at AT TIME ZONE 'Asia/Singapore')::date - 1) AND ((t.received_at AT TIME ZONE 'Asia/Singapore')::date + 1)
    AND (
      -- pending: may be one part of the transfer
      (NOT coalesce(p.is_verified,false) AND coalesce(p.verification_status,'pending') = 'pending' AND round(p.amount*100) <= round(t.amount*100))
      -- already verified: only when this payment or its receipt is for the same amount
      OR (p.is_verified AND coalesce(p.verification_status,'') <> 'rejected' AND (round(p.amount*100) = round(t.amount*100) OR p.proof_scan_amount = t.amount)))
  JOIN public.invoices i ON i.id = p.invoice_id
  JOIN public.branches b ON b.id = i.branch_id AND lower(coalesce(b.country,'')) LIKE 'sing%'
  LEFT JOIN public.students s ON s.id = i.student_id
  WHERE t.id = p_txn_id
    AND NOT EXISTS (SELECT 1 FROM public.bank_transaction_payments l WHERE l.payment_id = p.id)
$function$;

DROP FUNCTION public._bank_apply_match(uuid, uuid[], text);
CREATE FUNCTION public._bank_apply_match(p_txn_id uuid, p_payment_ids uuid[], p_by text, p_remember_payer boolean DEFAULT true) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE t record; v_pid uuid; v_note text;
BEGIN
  SELECT * INTO t FROM public.bank_transactions WHERE id = p_txn_id;
  FOREACH v_pid IN ARRAY p_payment_ids LOOP
    INSERT INTO public.bank_transaction_payments(txn_id, payment_id) VALUES (p_txn_id, v_pid);
    -- Already verified payments keep their amount, verifier and notes; the link alone records the bank confirmation.
    UPDATE public.payments SET is_verified = true, verification_status = 'verified', verified_by = p_by, verified_at = now(),
      notes = trim(both ' ' from coalesce(notes,'') || ' [Bank ref ' || t.txn_ref || ']')
    WHERE id = v_pid AND NOT coalesce(is_verified,false);
  END LOOP;
  IF p_remember_payer AND public._bank_norm_payer(t.payer_name) IS NOT NULL THEN
    INSERT INTO public.bank_payer_aliases(payer_name, student_id, created_from_txn, created_by)
    SELECT DISTINCT public._bank_norm_payer(t.payer_name), i.student_id, p_txn_id, p_by
    FROM public.payments p JOIN public.invoices i ON i.id = p.invoice_id
    WHERE p.id = ANY(p_payment_ids) AND i.student_id IS NOT NULL
    ON CONFLICT DO NOTHING;
  END IF;
  UPDATE public.bank_transactions SET status = 'matched', status_reason = NULL, matched_payment_id = p_payment_ids[1], matched_by = p_by, matched_at = now() WHERE id = p_txn_id;
  INSERT INTO public.security_audit_log(user_email, action, details) VALUES (p_by, 'bank_txn_matched', jsonb_build_object('txn_id', p_txn_id, 'payment_ids', to_jsonb(p_payment_ids), 'by', p_by));
END $function$;

DROP FUNCTION public.reconcile_bank_transaction(uuid);
CREATE FUNCTION public.reconcile_bank_transaction(p_txn_id uuid, p_link_only boolean DEFAULT false) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE t record; v_ids uuid[]; v_recorded numeric; v_verified boolean; v_hold boolean; v_linked boolean; v_ref boolean; n int; n_ref int; n_txn int := 0;
  v_reason text; n_ext int; n_ext_all int; v_ext uuid; n_pk int; v_pk uuid; n_open int; n_exact int;
BEGIN
  SELECT * INTO t FROM public.bank_transactions WHERE id = p_txn_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'missing'; END IF;
  IF t.status IN ('matched','partial') OR t.no_auto_match THEN RETURN t.status; END IF;

  -- 1. Receipt fits this transfer. The bank reference wins; otherwise amount and time must fit one receipt and one transfer.
  SELECT count(*), count(*) FILTER (WHERE g.ref_match) INTO n, n_ref FROM public._bank_receipt_groups(p_txn_id) g WHERE NOT g.any_linked;
  v_ref := n_ref > 0;
  IF n > 0 THEN
    SELECT array_agg(DISTINCT x), bool_and(g.all_verified), bool_or(g.on_hold) INTO v_ids, v_verified, v_hold
      FROM public._bank_receipt_groups(p_txn_id) g, unnest(g.payment_ids) x WHERE NOT g.any_linked AND (g.ref_match OR NOT v_ref);
    SELECT sum(amount) INTO v_recorded FROM public.payments WHERE id = ANY(v_ids);
    IF NOT v_ref THEN
      SELECT count(*) INTO n_txn FROM public.bank_transactions o
       WHERE o.id <> t.id AND o.amount = t.amount AND o.status NOT IN ('matched','partial')
         AND EXISTS (SELECT 1 FROM public._bank_receipt_groups(o.id) og WHERE og.time_match AND og.payment_ids && v_ids);
    END IF;
    -- Several receipts are one family transfer only when together they add up to it exactly.
    IF n_txn > 0 THEN v_reason := 'Several transfers fit this payment';
    ELSIF (CASE WHEN v_ref THEN n_ref ELSE n END) > 1 AND round(v_recorded*100) <> round(t.amount*100) THEN v_reason := 'Several payments have this amount and time';
    ELSIF v_hold THEN v_reason := 'Payment needs a staff decision before it can be confirmed';
    ELSIF NOT v_verified AND (p_link_only OR round(v_recorded*100) <> round(t.amount*100)) THEN v_reason := 'Payment is not verified yet';
    ELSE
      PERFORM 1 FROM public.payments WHERE id = ANY(v_ids) ORDER BY id FOR UPDATE;
      IF NOT EXISTS (SELECT 1 FROM public.bank_transaction_payments WHERE payment_id = ANY(v_ids)) THEN
        PERFORM public._bank_apply_match(p_txn_id, v_ids, CASE WHEN v_ref THEN 'ANEXT bank email (reference)' ELSE 'ANEXT bank email (amount and time)' END, v_ref);
        RETURN 'matched';
      END IF;
    END IF;
  END IF;

  -- 2. Remembered payer with exactly one payment of this amount, already verified or with an agreeing screenshot.
  IF v_reason IS NULL THEN
    SELECT count(*), min(c.payment_id::text) FILTER (WHERE c.exact_amount AND (c.verified OR (NOT p_link_only AND p.proof_scan_status = 'match')))::uuid
      INTO n_pk, v_pk FROM public._bank_txn_candidates(p_txn_id) c JOIN public.payments p ON p.id = c.payment_id WHERE c.payer_known;
    IF n_pk = 1 AND v_pk IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.bank_transactions o WHERE o.id <> t.id AND o.amount = t.amount AND o.status NOT IN ('matched','partial')
         AND public._bank_norm_payer(o.payer_name) = public._bank_norm_payer(t.payer_name) AND abs(extract(epoch FROM (o.received_at - t.received_at))) < 172800) THEN
      PERFORM 1 FROM public.payments WHERE id = v_pk FOR UPDATE;
      PERFORM public._bank_apply_match(p_txn_id, ARRAY[v_pk], 'ANEXT bank email (known payer)', false);
      RETURN 'matched';
    END IF;
  END IF;

  -- 3. External customer invoices (Singapore): exact balance + reference / name / known payer, only one fits.
  IF v_reason IS NULL AND NOT p_link_only THEN
    SELECT count(*) INTO n_ext_all FROM public._bank_external_candidates(p_txn_id);
    SELECT count(*), min(invoice_id::text)::uuid INTO n_ext, v_ext FROM public._bank_external_candidates(p_txn_id) WHERE ref_match OR name_match OR payer_known;
    IF n_ext = 1 AND NOT EXISTS (SELECT 1 FROM public._bank_txn_candidates(p_txn_id) WHERE exact_amount AND NOT verified) THEN
      PERFORM public._bank_apply_external(p_txn_id, v_ext, 'ANEXT bank email (external invoice)');
      RETURN 'matched';
    END IF;
    IF n_ext_all > 0 THEN v_reason := CASE WHEN n_ext > 1 THEN 'Several external invoices fit this transfer' ELSE 'Matches an external invoice amount' END; END IF;
  END IF;

  SELECT count(*) FILTER (WHERE (NOT verified AND (exact_amount OR payer_known OR name_match)) OR (verified AND payer_known)), count(*) FILTER (WHERE verified)
    INTO n_open, n_exact FROM public._bank_txn_candidates(p_txn_id);
  UPDATE public.bank_transactions SET status = CASE WHEN v_reason IS NOT NULL OR n_open > 0 THEN 'review' ELSE 'unmatched' END,
    status_reason = coalesce(v_reason, CASE WHEN n_open > 0 THEN 'Possible payment found, but the receipt does not confirm it'
      WHEN n_exact > 0 THEN 'A payment has this amount, but its screenshot shows no matching time'
      ELSE 'No payment with this amount and date' END)
  WHERE id = p_txn_id RETURNING status INTO v_reason;
  RETURN v_reason;
END $function$;

-- Retries every open transfer, newest first, in one call.
CREATE FUNCTION public.reconcile_open_bank_transactions(p_since timestamptz, p_link_only boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r record; n int := 0; m int := 0;
BEGIN
  FOR r IN SELECT id FROM public.bank_transactions WHERE status IN ('unmatched','review') AND NOT no_auto_match AND received_at >= p_since ORDER BY received_at DESC LOOP
    n := n + 1;
    IF public.reconcile_bank_transaction(r.id, p_link_only) = 'matched' THEN m := m + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('checked', n, 'matched', m);
END $function$;

DO $patch$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.access_bank_unmatch(text,uuid)'::regprocedure);
  n := replace(d, 'status_reason = ''Unlinked by staff'',', 'status_reason = ''Unlinked by staff'', no_auto_match = true,');
  IF n = d THEN RAISE EXCEPTION 'unmatch'; END IF; EXECUTE n;

  d := pg_get_functiondef('public.access_bank_transactions(text,text,date,date)'::regprocedure);
  n := replace(d, '''amount'', p.amount,', '''amount'', p.amount, ''payment_number'', coalesce(p.transfer_reference, p.payment_number), ''scanned'', p.proof_scan_amount,');
  n := replace(n, 't.status, t.status_reason,', 't.status, CASE WHEN t.no_auto_match AND t.status <> ''matched'' THEN ''Unlinked by staff'' ELSE t.status_reason END AS status_reason,');
  n := replace(n, 'ORDER BY c.payer_known DESC, c.exact_amount DESC', 'ORDER BY c.time_match DESC, c.payer_known DESC, c.exact_amount DESC');
  IF n NOT LIKE '%''scanned'', p.proof_scan_amount%' OR n NOT LIKE '%AS status_reason%' OR n NOT LIKE '%c.time_match DESC%' THEN RAISE EXCEPTION 'transactions'; END IF; EXECUTE n;

  d := pg_get_functiondef('public.access_bank_allocate(text,uuid,jsonb)'::regprocedure);
  n := replace(d, 'IF NOT FOUND OR v_p.is_verified OR coalesce(v_p.verification_status,''pending'')<>''pending'' THEN RAISE EXCEPTION ''A selected payment is no longer pending''; END IF;',
    'IF NOT FOUND OR coalesce(v_p.verification_status,''pending'') NOT IN (''pending'',''verified'') OR v_p.payment_method IN (''cash'',''credit'') THEN RAISE EXCEPTION ''A selected payment can no longer be linked''; END IF;');
  n := replace(n, 'IF coalesce(v_p.proof_scan_status,'''')=''mismatch'' THEN', 'IF NOT coalesce(v_p.is_verified,false) AND coalesce(v_p.proof_scan_status,'''')=''mismatch'' THEN');
  n := replace(n, '[Bank ref ''||t.txn_ref||'']'') WHERE id=v_pid;', '[Bank ref ''||t.txn_ref||'']'') WHERE id=v_pid AND NOT coalesce(is_verified,false);');
  IF n NOT LIKE '%can no longer be linked%' OR n NOT LIKE '%NOT coalesce(v_p.is_verified,false)%' OR n NOT LIKE '%WHERE id=v_pid AND NOT coalesce%' THEN RAISE EXCEPTION 'allocate'; END IF; EXECUTE n;

  d := pg_get_functiondef('public.access_bank_manual_search(text,uuid,date,date,numeric,numeric,text)'::regprocedure);
  n := replace(d, 'p.is_verified=false AND coalesce(p.verification_status,''pending'')=''pending'' AND p.amount>0', 'coalesce(p.verification_status,''pending'') IN (''pending'',''verified'') AND p.amount>0');
  n := replace(n, 'coalesce(p.proof_scan_status,'''')=''mismatch'' shortage,', 'NOT coalesce(p.is_verified,false) AND coalesce(p.proof_scan_status,'''')=''mismatch'' shortage, coalesce(p.is_verified,false) verified, coalesce(p.transfer_reference, p.payment_number) payment_number,');
  n := replace(n, '(i.created_at - t.received_at)))/60, false,', '(i.created_at - t.received_at)))/60, false, false, NULL,');
  n := replace(n, 'upper(i.invoice_number) LIKE ''%''||q||''%'' OR upper(coalesce(s.first_name', 'upper(i.invoice_number) LIKE ''%''||q||''%'' OR upper(coalesce(p.transfer_reference, p.payment_number)) LIKE ''%''||q||''%'' OR upper(coalesce(s.first_name');
  IF n NOT LIKE '%) verified, coalesce(p.transfer%' OR n NOT LIKE '%false, false, NULL,%' OR n NOT LIKE '%IN (''pending'',''verified'')%' OR n NOT LIKE '%p.payment_number)) LIKE%' THEN RAISE EXCEPTION 'search'; END IF; EXECUTE n;
END $patch$;

REVOKE ALL ON FUNCTION public._paid_at_sgt(text), public._bank_receipt_groups(uuid), public._bank_txn_candidates(uuid), public._bank_apply_match(uuid,uuid[],text,boolean),
  public.reconcile_bank_transaction(uuid,boolean), public.reconcile_open_bank_transactions(timestamptz,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._paid_at_sgt(text), public._bank_receipt_groups(uuid), public._bank_txn_candidates(uuid), public._bank_apply_match(uuid,uuid[],text,boolean),
  public.reconcile_bank_transaction(uuid,boolean), public.reconcile_open_bank_transactions(timestamptz,boolean) TO service_role;
