CREATE OR REPLACE FUNCTION public._payment_has_shared_proof(p_payment_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM payments target
    JOIN payments other ON other.proof_of_payment_url = target.proof_of_payment_url
      AND other.id <> target.id
      AND COALESCE(other.verification_status, 'pending') <> 'rejected'
      AND other.payment_method <> 'credit'
    WHERE target.id = p_payment_id
      AND target.proof_of_payment_url IS NOT NULL
      AND target.payment_method <> 'credit'
      AND COALESCE(target.verification_status, 'pending') <> 'rejected'
  );
$function$;

CREATE OR REPLACE FUNCTION public._payment_shared_note(p_payment_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH target AS (
    SELECT p.id, p.invoice_id, p.amount, p.payment_method, p.proof_of_payment_url,
      p.proof_scan_amount,
      CASE
        WHEN upper(COALESCE(NULLIF(b.currency, ''), 'SGD')) = 'AUD' THEN 'A$'
        WHEN upper(COALESCE(NULLIF(b.currency, ''), 'SGD')) = 'SGD' THEN 'S$'
        ELSE upper(b.currency) || ' '
      END AS prefix
    FROM payments p
    JOIN invoices i ON i.id = p.invoice_id
    LEFT JOIN branches b ON b.id = i.branch_id
    WHERE p.id = p_payment_id
  ), shares AS (
    SELECT p.id, p.amount, i.invoice_number, i.issue_date, i.created_at
    FROM payments p
    JOIN target t ON p.proof_of_payment_url = t.proof_of_payment_url
    JOIN invoices i ON i.id = p.invoice_id
    WHERE COALESCE(p.verification_status, 'pending') <> 'rejected'
      AND p.payment_method <> 'credit'
  ), summary AS (
    SELECT COUNT(*) AS payment_count, SUM(amount) AS allocated_total FROM shares
  )
  SELECT CASE WHEN summary.payment_count < 2 THEN NULL ELSE format(
    'Shared %s transfer %s%s: %s%s applied to this invoice; %s.',
    CASE
      WHEN target.payment_method = 'paynow' THEN 'PayNow'
      WHEN target.payment_method = 'bank_transfer' THEN 'Bank Transfer'
      ELSE initcap(replace(target.payment_method, '_', ' '))
    END,
    target.prefix,
    to_char(round(COALESCE(target.proof_scan_amount, summary.allocated_total), 2), 'FM999999990.00'),
    target.prefix,
    to_char(round(target.amount, 2), 'FM999999990.00'),
    COALESCE((
      SELECT string_agg(
        format('%s%s also applied to %s', target.prefix, to_char(round(s.amount, 2), 'FM999999990.00'), s.invoice_number),
        '; ' ORDER BY s.issue_date, s.created_at, s.invoice_number
      )
      FROM shares s WHERE s.id <> target.id
    ), 'no other invoice')
  ) END
  FROM target JOIN summary ON true
  WHERE target.proof_of_payment_url IS NOT NULL
    AND target.payment_method <> 'credit'
    AND COALESCE((SELECT verification_status FROM payments WHERE id = target.id), 'pending') <> 'rejected';
$function$;

CREATE OR REPLACE FUNCTION public._payment_refresh_shared_notes(p_proof_url text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NULLIF(p_proof_url, '') IS NULL THEN RETURN; END IF;
  UPDATE payments p
  SET notes = NULLIF(concat_ws(
    E'\n',
    NULLIF(array_to_string(ARRAY(
      SELECT line FROM unnest(string_to_array(COALESCE(p.notes, ''), E'\n')) AS line
      WHERE line <> '' AND line NOT LIKE 'Shared % transfer % applied to this invoice;%'
    ), E'\n'), ''),
    public._payment_shared_note(p.id)
  ), '')
  WHERE p.proof_of_payment_url = p_proof_url
    AND p.payment_method <> 'credit'
    AND COALESCE(p.verification_status, 'pending') <> 'rejected';
END;
$function$;

REVOKE ALL ON FUNCTION public._payment_has_shared_proof(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._payment_shared_note(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._payment_refresh_shared_notes(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apply_scanned_payment_amount(p_password text, p_payment_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_pay payments%ROWTYPE; v_inv invoices%ROWTYPE; v_scope text; v_super boolean := false; v_actor text; v_name text;
BEGIN
  SELECT * INTO v_pay FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF v_pay.proof_scan_amount IS NULL OR v_pay.proof_scan_amount <= 0 THEN RAISE EXCEPTION 'No scanned amount to apply'; END IF;
  IF round(v_pay.proof_scan_amount,2) = round(v_pay.amount,2) THEN RETURN 'unchanged'; END IF;
  IF public._payment_has_shared_proof(p_payment_id) THEN
    RAISE EXCEPTION 'This proof is shared across invoices. Keep each invoice''s allocated amount instead of applying the full transfer.';
  END IF;
  SELECT * INTO v_inv FROM invoices WHERE id = v_pay.invoice_id;

  v_actor := auth.jwt()->>'email';
  IF v_actor IS NOT NULL AND public.is_superadmin(v_actor) THEN v_super := true; END IF;
  IF NOT v_super AND coalesce(p_password,'') <> '' THEN
    v_scope := _access_scope(p_password);
    IF v_scope = '*' THEN v_super := true; v_actor := 'access (all branches)';
    ELSIF NOT _scope_has(v_scope, v_inv.branch_id::text) THEN RAISE EXCEPTION 'Not your branch';
    ELSE v_actor := 'access ('||v_scope||')'; END IF;
  END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;

  IF v_super THEN
    INSERT INTO payment_amount_corrections(source, submission_id, invoice_id, old_total, new_total, evidence, created_by)
    VALUES ('payment_rescan', v_pay.id, v_pay.invoice_id, v_pay.amount, v_pay.proof_scan_amount, 'Rescanned proof of '||coalesce(v_pay.payment_number,''), v_actor);
    UPDATE payments SET amount = v_pay.proof_scan_amount, proof_scan_status = 'match', updated_at = now() WHERE id = v_pay.id;
    RETURN 'applied';
  END IF;

  IF EXISTS (SELECT 1 FROM invoice_action_requests WHERE action_type='payment_amount' AND status='pending' AND request_data->>'payment_id' = v_pay.id::text) THEN
    RAISE EXCEPTION 'A change for this payment is already waiting for approval';
  END IF;
  SELECT btrim(first_name||' '||coalesce(last_name,'')) INTO v_name FROM students WHERE id = v_inv.student_id;
  INSERT INTO invoice_action_requests(invoice_id, action_type, request_data, requested_by_email, invoice_number, student_name, status)
  VALUES (v_pay.invoice_id, 'payment_amount', jsonb_build_object('payment_id', v_pay.id, 'payment_number', v_pay.payment_number, 'old_amount', v_pay.amount, 'new_amount', v_pay.proof_scan_amount),
    v_actor, v_inv.invoice_number, coalesce(v_name, v_inv.customer_name, ''), 'pending');
  RETURN 'requested';
END $function$;

CREATE OR REPLACE FUNCTION public.approve_scanned_payment_amount(p_request_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r invoice_action_requests%ROWTYPE; v_pay payments%ROWTYPE; v_actor text := auth.jwt()->>'email'; v_amt numeric; v_pid uuid;
BEGIN
  IF v_actor IS NULL OR NOT public.is_superadmin(v_actor) THEN RAISE EXCEPTION 'Superadmin only'; END IF;
  SELECT * INTO r FROM invoice_action_requests WHERE id = p_request_id AND action_type='payment_amount' AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  v_pid := (r.request_data->>'payment_id')::uuid; v_amt := (r.request_data->>'new_amount')::numeric;
  SELECT * INTO v_pay FROM payments WHERE id = v_pid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF public._payment_has_shared_proof(v_pid) THEN
    RAISE EXCEPTION 'This proof is shared across invoices. Keep each invoice''s allocated amount instead of applying the full transfer.';
  END IF;
  INSERT INTO payment_amount_corrections(source, submission_id, invoice_id, old_total, new_total, evidence, created_by)
  VALUES ('payment_rescan', v_pay.id, v_pay.invoice_id, v_pay.amount, v_amt, 'Approved rescan request by '||coalesce(r.requested_by_email,''), v_actor);
  UPDATE payments SET amount = v_amt, proof_scan_status = 'match', updated_at = now() WHERE id = v_pid;
  UPDATE invoice_action_requests SET status='approved', reviewed_by=v_actor, reviewed_at=now() WHERE id = p_request_id;
END $function$;

CREATE OR REPLACE FUNCTION public._impl_pay_public_chat_invoice(p_session_id uuid, p_student_id uuid, p_invoice_ids uuid[], p_payment_method text, p_proof_url text, p_client_ref text)
RETURNS TABLE(payment_count integer, total_amount numeric, credit_used numeric, cash_amount numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_invoice RECORD;
  v_total numeric := 0;
  v_available_credit numeric := 0;
  v_credit_used numeric := 0;
  v_remaining numeric := 0;
  v_credit_alloc numeric;
  v_cash_alloc numeric;
  v_payment_number text;
  v_count integer := 0;
BEGIN
  IF NOT public._validate_public_chat_session(p_session_id, p_student_id, NULL) THEN
    RAISE EXCEPTION 'Invalid chat session';
  END IF;
  IF p_invoice_ids IS NULL OR array_length(p_invoice_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'No invoices selected';
  END IF;
  IF p_client_ref IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.payments p WHERE p.client_ref LIKE p_client_ref || '%') THEN
    RETURN QUERY
      SELECT COUNT(*)::integer,
             COALESCE(SUM(p.amount), 0)::numeric,
             COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'credit'), 0)::numeric,
             COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method <> 'credit'), 0)::numeric
      FROM public.payments p
      WHERE p.client_ref LIKE p_client_ref || '%';
    RETURN;
  END IF;

  FOR v_invoice IN
    SELECT inv.id, inv.invoice_number, inv.status, inv.balance_due
    FROM public.invoices inv
    WHERE inv.id = ANY (p_invoice_ids) AND inv.student_id = p_student_id
    ORDER BY inv.issue_date ASC, inv.created_at ASC
    FOR UPDATE
  LOOP
    IF v_invoice.status IN ('cancelled', 'refunded') THEN RAISE EXCEPTION 'Invoice % cannot be paid', v_invoice.invoice_number; END IF;
    IF COALESCE(v_invoice.balance_due, 0) <= 0 THEN RAISE EXCEPTION 'Invoice % has no outstanding balance', v_invoice.invoice_number; END IF;
    v_total := v_total + v_invoice.balance_due;
    v_count := v_count + 1;
  END LOOP;
  IF v_count <> array_length(p_invoice_ids, 1) THEN RAISE EXCEPTION 'One or more invoices were not found'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('student_credit:' || p_student_id::text, 0));
  v_available_credit := GREATEST(COALESCE(public.get_student_available_credit(p_student_id), 0), 0);
  v_credit_used := round(LEAST(v_available_credit, v_total), 2);
  v_remaining := round(v_total - v_credit_used, 2);
  IF v_remaining > 0 THEN
    IF p_payment_method NOT IN ('paynow', 'bank_transfer') THEN RAISE EXCEPTION 'Invalid payment method'; END IF;
    IF p_proof_url IS NULL OR btrim(p_proof_url) = '' THEN RAISE EXCEPTION 'Proof of payment is required'; END IF;
  END IF;

  FOR v_invoice IN
    SELECT inv.id, inv.invoice_number, inv.balance_due
    FROM public.invoices inv
    WHERE inv.id = ANY (p_invoice_ids) AND inv.student_id = p_student_id
    ORDER BY inv.issue_date ASC, inv.created_at ASC
  LOOP
    v_credit_alloc := round(LEAST(v_credit_used, v_invoice.balance_due), 2);
    v_credit_used := v_credit_used - v_credit_alloc;
    v_cash_alloc := round(v_invoice.balance_due - v_credit_alloc, 2);
    IF v_credit_alloc > 0 THEN
      INSERT INTO public.student_credits (student_id, amount, type, reference_id, description, created_by)
      VALUES (p_student_id, -v_credit_alloc, 'credit_hold', v_invoice.id::text,
        format('Credit on hold for Invoice #%s (pending verification)', v_invoice.invoice_number), 'public_hello_chat');
      v_payment_number := public.generate_payment_number();
      INSERT INTO public.payments (
        invoice_id, payment_number, payment_method, amount, payment_date, reference_number,
        proof_of_payment_url, notes, processed_by, is_verified, verification_status, created_by, updated_by, client_ref
      ) VALUES (
        v_invoice.id, v_payment_number, 'credit', v_credit_alloc, CURRENT_DATE, v_invoice.invoice_number, NULL,
        format('Student credit applied (on hold until verification); session=%s', p_session_id), 'public_hello_chat',
        false, 'pending_verification', 'public_hello_chat', 'public_hello_chat',
        CASE WHEN p_client_ref IS NULL THEN NULL ELSE p_client_ref || ':cr:' || v_invoice.id::text END
      );
    END IF;
    IF v_cash_alloc > 0 THEN
      v_payment_number := public.generate_payment_number();
      INSERT INTO public.payments (
        invoice_id, payment_number, payment_method, amount, payment_date, reference_number,
        proof_of_payment_url, notes, processed_by, is_verified, verification_status, created_by, updated_by, client_ref
      ) VALUES (
        v_invoice.id, v_payment_number, p_payment_method, v_cash_alloc, CURRENT_DATE, v_invoice.invoice_number, p_proof_url,
        format('Public hello chat invoice payment pending verification; session=%s', p_session_id), 'public_hello_chat',
        false, 'pending_verification', 'public_hello_chat', 'public_hello_chat',
        CASE WHEN p_client_ref IS NULL THEN NULL ELSE p_client_ref || ':cash:' || v_invoice.id::text END
      );
    END IF;
  END LOOP;

  PERFORM public._payment_refresh_shared_notes(p_proof_url);
  DELETE FROM public.hello_prepay_adjustments WHERE invoice_id = ANY (p_invoice_ids);
  DELETE FROM public.hello_membership_adjustments WHERE invoice_id = ANY (p_invoice_ids);
  RETURN QUERY SELECT v_count, v_total, round(LEAST(v_available_credit, v_total), 2), v_remaining;
END;
$function$;

CREATE OR REPLACE FUNCTION public.access_invoice_payments(p_password text, p_invoice_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_scope text := _access_scope(p_password); v_branch text;
BEGIN
  IF v_scope IS NULL THEN RAISE EXCEPTION 'Invalid password'; END IF;
  SELECT branch_id INTO v_branch FROM invoices WHERE id = p_invoice_id;
  IF NOT FOUND THEN RETURN '[]'::jsonb; END IF;
  IF v_scope <> '*' AND NOT _scope_has(v_scope, v_branch) THEN RAISE EXCEPTION 'Not your branch'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'id', id, 'invoice_id', invoice_id, 'payment_number', payment_number, 'payment_date', payment_date, 'amount', amount,
    'payment_method', payment_method, 'reference_number', reference_number,
    'verification_status', verification_status, 'is_verified', is_verified,
    'proof_of_payment_url', proof_of_payment_url, 'extra_proofs', extra_proofs,
    'proof_scan_amount', proof_scan_amount, 'proof_scan_details', proof_scan_details,
    'client_ref', client_ref, 'notes', notes, 'created_at', created_at)
    ORDER BY payment_date, created_at) FROM payments WHERE invoice_id = p_invoice_id), '[]'::jsonb);
END $function$;

DO $correction$
DECLARE
  v_pay payments%ROWTYPE;
  v_membership payments%ROWTYPE;
  v_invoice invoices%ROWTYPE;
BEGIN
  SELECT * INTO v_pay FROM payments WHERE id = '71b39a04-8695-4283-b7f8-51fb2ffcbe5e' FOR UPDATE;
  SELECT * INTO v_membership FROM payments WHERE id = 'ff1a2702-5a31-43de-b4d2-413bd06da1da' FOR UPDATE;
  IF v_pay.id IS NULL OR v_membership.id IS NULL THEN RAISE EXCEPTION 'Shared payment rows not found'; END IF;
  IF v_pay.invoice_id <> 'e2a5b265-8bb4-44e3-bf67-95ca656a80cc'
     OR v_membership.invoice_id <> 'd6848f32-5ca3-4ce4-a69b-de934caf7f73'
     OR v_pay.proof_of_payment_url IS DISTINCT FROM 'public-hello/balmoral/1797581404446_JOSHUA_PAH.png'
     OR v_membership.proof_of_payment_url IS DISTINCT FROM v_pay.proof_of_payment_url
     OR round(v_pay.amount, 2) <> 628.60 OR round(v_membership.amount, 2) <> 40.00
     OR round(v_pay.proof_scan_amount, 2) <> 628.60 THEN
    RAISE EXCEPTION 'Shared payment no longer matches the audited state';
  END IF;

  INSERT INTO payment_amount_corrections(source, submission_id, invoice_id, old_total, new_total, evidence, created_by)
  VALUES ('shared_transfer_allocation', v_pay.id, v_pay.invoice_id, v_pay.amount, 588.60,
    'Restored INV-202612-0536 allocation; the remaining S$40.00 is applied to INV-202612-0547 from the same S$628.60 transfer',
    'shared-transfer-note-fix');

  UPDATE payments
  SET amount = 588.60,
    proof_scan_status = 'match',
    proof_scan_details = COALESCE(proof_scan_details, '{}'::jsonb) || jsonb_build_object(
      'group_size', 2, 'group_total', 628.60, 'allocated_amount', 588.60,
      'allocation_corrected_at', now(), 'allocation_correction', 'shared_transfer_allocation'),
    updated_at = now()
  WHERE id = v_pay.id;

  UPDATE payments
  SET proof_scan_status = 'match',
    proof_scan_details = COALESCE(proof_scan_details, '{}'::jsonb) || jsonb_build_object(
      'group_size', 2, 'group_total', 628.60, 'allocated_amount', 40.00),
    updated_at = now()
  WHERE id = v_membership.id;

  PERFORM public._payment_refresh_shared_notes(v_pay.proof_of_payment_url);
  PERFORM public.recalc_invoice_from_payments(v_pay.invoice_id);
  PERFORM public.recalc_invoice_from_payments(v_membership.invoice_id);

  SELECT * INTO v_invoice FROM invoices WHERE id = v_pay.invoice_id;
  IF round(v_invoice.total_amount, 2) <> 599.50 OR round(v_invoice.amount_paid, 2) <> 599.50 OR round(v_invoice.balance_due, 2) <> 0.00 THEN
    RAISE EXCEPTION 'Corrected invoice totals do not match: total %, paid %, balance %', v_invoice.total_amount, v_invoice.amount_paid, v_invoice.balance_due;
  END IF;
  SELECT * INTO v_invoice FROM invoices WHERE id = v_membership.invoice_id;
  IF round(v_invoice.total_amount, 2) <> 40.00 OR round(v_invoice.amount_paid, 2) <> 40.00 OR round(v_invoice.balance_due, 2) <> 0.00 THEN
    RAISE EXCEPTION 'Membership invoice totals changed unexpectedly';
  END IF;
END;
$correction$;