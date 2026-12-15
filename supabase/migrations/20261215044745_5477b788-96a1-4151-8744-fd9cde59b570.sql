CREATE OR REPLACE FUNCTION public._invoice_status_follows_balance()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $fn$
DECLARE v_gap numeric;
BEGIN
  IF NEW.status IN ('paid','verified') THEN
    v_gap := round(coalesce(NEW.total_amount,0) - coalesce(NEW.amount_paid,0), 2);
    IF v_gap > 0.009 THEN
      NEW.status := CASE WHEN coalesce(NEW.amount_paid,0) > 0 THEN 'partially_paid' ELSE 'unpaid' END;
      NEW.balance_due := v_gap;
    END IF;
  END IF;
  RETURN NEW;
END $fn$;

DROP TRIGGER IF EXISTS zz_invoice_status_follows_balance ON public.invoices;
CREATE TRIGGER zz_invoice_status_follows_balance BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public._invoice_status_follows_balance();

CREATE OR REPLACE FUNCTION public.admin_recalc_invoice(p_invoice_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
BEGIN
  IF NOT public.is_superadmin(auth.jwt()->>'email') THEN RAISE EXCEPTION 'Only superadmin can recalculate an invoice'; END IF;
  PERFORM public.recalc_invoice_from_payments(p_invoice_id);
END $fn$;
REVOKE ALL ON FUNCTION public.admin_recalc_invoice(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_recalc_invoice(uuid) TO authenticated, service_role;
COMMENT ON FUNCTION public.admin_recalc_invoice(uuid) IS 'Superadmin-only (checked inside): recomputes paid, balance and status after an invoice edit.';

CREATE OR REPLACE FUNCTION public.admin_verify_school_fees_submission(p_id uuid, p_verified_by text DEFAULT 'admin'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  sub public.public_chat_payment_submissions;
  v_invoice_id uuid;
BEGIN
  SELECT * INTO sub FROM public.public_chat_payment_submissions WHERE id = p_id;
  IF FOUND THEN
    v_invoice_id := public._resolve_chat_submission_invoice(sub);
    UPDATE public.public_chat_payment_submissions
       SET status = 'verified',
           notes = COALESCE(notes, '') || format(E'\nVerified by %s at %s', p_verified_by, now())
     WHERE id = p_id;
  ELSIF EXISTS (SELECT 1 FROM public.invoices WHERE id = p_id) THEN
    v_invoice_id := p_id;  -- invoice-backed School fees row
  ELSE
    RAISE EXCEPTION 'School fees submission % not found', p_id;
  END IF;

  IF v_invoice_id IS NOT NULL THEN
    UPDATE public.payments
       SET is_verified = true, verification_status = 'verified', verified_at = now(), updated_at = now(), updated_by = p_verified_by
     WHERE invoice_id = v_invoice_id AND coalesce(verification_status,'') <> 'rejected';

    UPDATE public.invoices SET updated_at = now(), updated_by = p_verified_by WHERE id = v_invoice_id;

    PERFORM public.consume_credit_hold(v_invoice_id, p_verified_by);

    -- Status follows the balance: verified only when payments cover the total.
    PERFORM public.recalc_invoice_from_payments(v_invoice_id);

    UPDATE public.lesson_bookings SET status = 'booked', approved_by = p_verified_by, approved_at = now()
     WHERE invoice_id = v_invoice_id AND status = 'requested';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public._edit_item_metadata(it jsonb)
 RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $fn$
DECLARE v_md jsonb := nullif(it->'metadata','null'::jsonb); v_val numeric;
BEGIN
  IF NOT (it ? 'discount_value') THEN RETURN v_md; END IF;
  v_md := coalesce(v_md,'{}'::jsonb) - 'line_discount';
  v_val := coalesce(nullif(it->>'discount_value','')::numeric, 0);
  IF v_val > 0 THEN
    v_md := v_md || jsonb_build_object('line_discount',
      jsonb_build_object('type', coalesce(nullif(it->>'discount_type',''),'amount'), 'value', v_val));
  END IF;
  RETURN nullif(v_md, '{}'::jsonb);
END $fn$;
REVOKE ALL ON FUNCTION public._edit_item_metadata(jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_invoice_edit_decide(p_password text, p_id uuid, p_approve boolean, p_reason text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
          nullif(it->>'size_variant',''), _edit_item_metadata(it));
      END IF;
    ELSE
      UPDATE invoice_items SET product_id=(it->>'product_id')::uuid, description=it->>'description',
        quantity=(it->>'quantity')::numeric, unit_price=(it->>'unit_price')::numeric,
        tax_rate=coalesce((it->>'tax_rate')::numeric,0), tax_amount=coalesce((it->>'tax_amount')::numeric,0),
        total_amount=(it->>'total_amount')::numeric, size_variant=nullif(it->>'size_variant',''),
        metadata=_edit_item_metadata(it), updated_at=now()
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
END $function$;