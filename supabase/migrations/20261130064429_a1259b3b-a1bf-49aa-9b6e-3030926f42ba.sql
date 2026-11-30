DROP FUNCTION IF EXISTS public._hello_allowed_discounts(uuid,uuid,integer);
CREATE OR REPLACE FUNCTION public._hello_allowed_discounts(p_student_id uuid, p_term_id uuid, p_weeks integer, p_plan text, OUT early numeric, OUT sibling numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE t record; v_full integer; v_sib numeric; v_partial boolean;
BEGIN
  early := 0; sibling := 0;
  IF p_term_id IS NULL THEN RETURN; END IF;
  SELECT start_date, total_weeks INTO t FROM term_calendars WHERE id = p_term_id;
  v_full := coalesce(t.total_weeks, 0);
  v_partial := coalesce(p_plan,'') = 'four_weeks' OR (p_plan IS NULL AND v_full > 0 AND p_weeks < v_full);
  IF NOT v_partial AND v_full IN (10,12) AND p_weeks >= v_full AND t.start_date IS NOT NULL
     AND (now() AT TIME ZONE 'Asia/Singapore')::date <= t.start_date THEN early := 10; END IF;
  IF p_weeks >= 4 THEN
    v_sib := public.get_public_sibling_discount(p_student_id);
    IF v_sib > 0 THEN
      IF v_partial THEN sibling := least(5, v_sib);
      ELSIF NOT public.sibling_discount_used(p_student_id, p_term_id) THEN sibling := v_sib; END IF;
    END IF;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public._hello_allowed_discounts(uuid,uuid,integer,text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_public_chat_invoice(p_session_id uuid, p_student_id uuid, p_branch_id text, p_category text, p_items jsonb, p_amount numeric, p_payment_method text, p_proof_url text, p_client_ref text DEFAULT NULL::text)
 RETURNS TABLE(invoice_id uuid, invoice_number text, payment_number text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_invoice_id uuid;
  v_invoice_number text;
  v_payment_number text;
  v_branch_country text;
  v_item jsonb;
  v_product record;
  v_qty integer;
  v_customer_unit numeric;
  v_line_total numeric;
  v_line_net numeric;
  v_line_tax numeric;
  v_discount numeric;
  v_discount_net numeric;
  v_plan text;
  v_subtotal numeric := 0;
  v_discount_total numeric := 0;
  v_net_total numeric := 0;
  v_tax_amount numeric := 0;
  v_grand_total numeric := 0;
  v_size_variant text;
  v_grading_slot_id uuid;
  v_term_id uuid;
  v_term_name text;
  v_available_credit numeric := 0;
  v_credit_used numeric := 0;
  v_remaining numeric := 0;
  v_tax_rate numeric := 0;
  v_tax_inclusive boolean := false;
  v_allow record;
  v_early_use numeric;
  v_sib_use numeric;
BEGIN
  IF NOT public._validate_public_chat_session(p_session_id, p_student_id, p_branch_id) THEN
    RAISE EXCEPTION 'Invalid chat session';
  END IF;

  IF NULLIF(trim(COALESCE(p_client_ref, '')), '') IS NOT NULL THEN
    SELECT i.id, i.invoice_number INTO v_invoice_id, v_invoice_number
    FROM public.invoices i
    WHERE i.created_by = 'public_hello_chat'
      AND i.internal_notes LIKE '%client_ref=' || trim(p_client_ref) || ';%'
    ORDER BY i.created_at DESC
    LIMIT 1;
  END IF;

  IF v_invoice_id IS NULL AND p_items IS NOT NULL AND jsonb_typeof(p_items) = 'array' THEN
    SELECT i.invoice_number INTO v_invoice_number
    FROM public.invoices i
    WHERE i.created_by = 'public_hello_chat'
      AND i.student_id = p_student_id
      AND i.created_at > now() - interval '24 hours'
      AND COALESCE(i.status, '') NOT IN ('cancelled', 'void', 'refunded')
      AND EXISTS (SELECT 1 FROM public.payments p WHERE p.invoice_id = i.id AND COALESCE(p.verification_status, '') <> 'rejected')
      AND NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.invoice_id = i.id AND p.payment_method <> 'credit' AND p.verification_status = 'rejected')
      AND public._hello_items_fingerprint(p_items) = (
        SELECT string_agg(
                 ii.product_id::text || ':' || upper(COALESCE(ii.size_variant, '')),
                 '|' ORDER BY ii.product_id::text || ':' || upper(COALESCE(ii.size_variant, '')))
        FROM public.invoice_items ii
        WHERE ii.invoice_id = i.id AND ii.product_id IS NOT NULL AND COALESCE(ii.metadata->>'discount_kind','') = ''
      )
    ORDER BY i.created_at DESC
    LIMIT 1;
    IF v_invoice_number IS NOT NULL THEN
      RAISE EXCEPTION 'Already submitted (%). This payment was already received; please do not pay again.', v_invoice_number
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;
  IF v_invoice_id IS NOT NULL THEN
    SELECT p.payment_number INTO v_payment_number
    FROM public.payments p
    WHERE p.invoice_id = v_invoice_id
    ORDER BY p.created_at DESC
    LIMIT 1;
    RETURN QUERY SELECT v_invoice_id, v_invoice_number, v_payment_number;
    RETURN;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'No payment items provided';
  END IF;

  SELECT b.country INTO v_branch_country FROM public.branches b WHERE b.id = p_branch_id;
  v_tax_rate := CASE lower(COALESCE(v_branch_country, ''))
    WHEN 'singapore' THEN 0.09
    WHEN 'australia' THEN 0.10
    ELSE 0
  END;
  v_tax_inclusive := lower(COALESCE(v_branch_country, '')) = 'australia';

  v_invoice_number := public._next_invoice_number();
  INSERT INTO public.invoices (
    invoice_number, student_id, branch_id, status, subtotal, tax_amount, discount_amount,
    total_amount, amount_paid, balance_due, issue_date, due_date, notes, internal_notes,
    created_by, updated_by
  ) VALUES (
    v_invoice_number, p_student_id, p_branch_id, 'paid', 0, 0, 0, 0, 0, 0,
    CURRENT_DATE, CURRENT_DATE, format('Public hello chat payment: %s', p_category),
    format('source=public_hello_chat; pending verification; session=%s; client_ref=%s;', p_session_id, COALESCE(NULLIF(trim(COALESCE(p_client_ref,'')),''), gen_random_uuid()::text)),
    'public_hello_chat', 'public_hello_chat'
  ) RETURNING id INTO v_invoice_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := GREATEST(COALESCE((v_item->>'qty')::integer, 1), 1);
    v_customer_unit := GREATEST(COALESCE((v_item->>'unit_price')::numeric, 0), 0);
    v_discount := GREATEST(COALESCE((v_item->>'discount')::numeric, 0), 0);
    v_plan := NULLIF(v_item->>'payment_plan', '');
    v_grading_slot_id := NULLIF(v_item->>'grading_slot_id', '')::uuid;
    v_term_id := NULLIF(v_item->>'term_id', '')::uuid;
    v_term_name := NULLIF(v_item->>'term_name', '');

    IF NULLIF(v_item->>'package_key', '') IS NOT NULL THEN
      SELECT (SELECT pp.id FROM public.products pp WHERE pp.metadata->>'guards_package_product' = g.item_key LIMIT 1) AS id, g.name, jsonb_build_object('guards_package', g.item_key) AS metadata, g.price
        INTO v_product
      FROM public.get_public_guards_products(p_branch_id) g
      WHERE g.item_type = 'package' AND g.item_key = v_item->>'package_key' LIMIT 1;
      IF v_product.name IS NULL OR v_product.id IS NULL THEN RAISE EXCEPTION 'Package not available'; END IF;
      v_customer_unit := v_product.price;
    ELSE
      SELECT p.id, p.name, COALESCE(p.metadata, '{}'::jsonb) AS metadata, NULL::numeric AS price INTO v_product
      FROM public.products p WHERE p.id = NULLIF(v_item->>'product_id', '')::uuid LIMIT 1;
      IF v_product.id IS NULL THEN RAISE EXCEPTION 'Invalid product in cart'; END IF;
    END IF;

    v_line_total := round(v_customer_unit * v_qty, 2);
    v_discount := LEAST(v_discount, v_line_total);
    v_early_use := 0; v_sib_use := 0;
    IF v_discount > 0 THEN
      IF v_term_id IS NULL THEN RAISE EXCEPTION 'Discount not allowed on this item'; END IF;
      SELECT * INTO v_allow FROM public._hello_allowed_discounts(p_student_id, v_term_id, v_qty, v_plan);
      v_early_use := LEAST(v_discount, v_allow.early);
      v_sib_use := round(v_discount - v_early_use, 2);
      IF v_sib_use > v_allow.sibling + 0.005 THEN RAISE EXCEPTION 'Discount not allowed for this payment. Please refresh and try again.'; END IF;
    END IF;
    IF v_tax_inclusive AND v_tax_rate > 0 THEN
      v_line_net := round(v_line_total / (1 + v_tax_rate), 2);
      v_discount_net := round(v_discount / (1 + v_tax_rate), 2);
      v_line_tax := public._tax_floor((v_line_total - v_discount) - ((v_line_total - v_discount) / (1 + v_tax_rate)));
    ELSE
      v_line_net := v_line_total;
      v_discount_net := v_discount;
      v_line_tax := public._tax_floor((v_line_total - v_discount) * v_tax_rate);
    END IF;

    v_subtotal := v_subtotal + v_line_net;
    v_discount_total := v_discount_total + v_discount_net;
    v_tax_amount := v_tax_amount + v_line_tax;
    v_size_variant := NULLIF(COALESCE(v_item->>'size_variant', v_item->>'size', v_item->>'variant'), '');

    INSERT INTO public.invoice_items (
      invoice_id, product_id, size_variant, description, quantity, unit_price,
      tax_rate, tax_amount, total_amount, metadata, created_by, updated_by
    ) VALUES (
      v_invoice_id, v_product.id, v_size_variant,
      CASE WHEN v_term_name IS NOT NULL THEN v_product.name || ' — ' || v_term_name ELSE v_product.name END,
      v_qty, v_customer_unit, round(v_tax_rate * 100, 2), v_line_tax, v_line_total,
      jsonb_build_object(
        'source', 'public_hello_chat', 'customer_unit_price', v_customer_unit,
        'customer_line_total', v_line_total - v_discount,
        'grading_slot_id', v_grading_slot_id, 'term_id', v_term_id, 'term_name', v_term_name,
        'payment_plan', v_plan, 'weeks', v_qty, 'plan_discount', v_discount,
        'selected_options', COALESCE(v_item->'selected_options', '{}'::jsonb),
        'product_metadata', v_product.metadata, 'tax_inclusive', v_tax_inclusive,
        'guards_package', v_product.metadata->>'guards_package'
      ) || jsonb_strip_nulls(jsonb_build_object(
        'early_payment_discount', CASE WHEN v_early_use > 0 THEN true END, 'early_payment_discount_amount', NULLIF(v_early_use,0),
        'sibling_discount', CASE WHEN v_sib_use > 0 THEN true END, 'sibling_discount_amount', NULLIF(v_sib_use,0))),
      'public_hello_chat', 'public_hello_chat'
    );
  END LOOP;

  v_net_total := GREATEST(round(v_subtotal - v_discount_total, 2), 0);
  IF NOT v_tax_inclusive THEN v_tax_amount := public._tax_floor(v_net_total * v_tax_rate); END IF;
  v_grand_total := round(v_net_total + v_tax_amount, 2);

  IF abs(v_grand_total - round(p_amount, 2)) > 0.01 THEN
    RAISE EXCEPTION 'Payment total does not match invoice total';
  END IF;

  UPDATE public.invoices
  SET subtotal = v_subtotal, tax_amount = v_tax_amount, discount_amount = v_discount_total,
      total_amount = v_grand_total, amount_paid = v_grand_total, balance_due = 0,
      updated_at = now(), updated_by = 'public_hello_chat'
  WHERE id = v_invoice_id;

  PERFORM pg_advisory_xact_lock(hashtextextended('student_credit:' || p_student_id::text, 0));
  v_available_credit := GREATEST(COALESCE(public.get_student_available_credit(p_student_id), 0), 0);
  v_credit_used := round(LEAST(v_available_credit, v_grand_total), 2);
  v_remaining := round(v_grand_total - v_credit_used, 2);

  IF v_remaining > 0 AND p_payment_method NOT IN ('paynow', 'bank_transfer') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  IF v_credit_used > 0 THEN
    INSERT INTO public.student_credits (student_id, amount, type, reference_id, description, created_by)
    VALUES (p_student_id, -v_credit_used, 'credit_hold', v_invoice_id::text,
      format('Credit on hold for Invoice #%s (pending verification)', v_invoice_number), 'public_hello_chat');

    v_payment_number := public.generate_payment_number();
    INSERT INTO public.payments (
      invoice_id, payment_number, payment_method, amount, payment_date, reference_number,
      proof_of_payment_url, notes, processed_by, is_verified, verification_status, created_by, updated_by
    ) VALUES (
      v_invoice_id, v_payment_number, 'credit', v_credit_used, CURRENT_DATE, v_invoice_number,
      NULL, format('Student credit applied (on hold until verification); session=%s', p_session_id),
      'public_hello_chat', false, 'pending', 'public_hello_chat', 'public_hello_chat'
    );
  END IF;

  IF v_remaining > 0 THEN
    v_payment_number := public.generate_payment_number();
    INSERT INTO public.payments (
      invoice_id, payment_number, payment_method, amount, payment_date, reference_number,
      proof_of_payment_url, notes, processed_by, is_verified, verification_status, created_by, updated_by
    ) VALUES (
      v_invoice_id, v_payment_number, p_payment_method, v_remaining, CURRENT_DATE, v_invoice_number,
      p_proof_url, format('Public hello chat payment pending verification; session=%s', p_session_id),
      'public_hello_chat', false, 'pending', 'public_hello_chat', 'public_hello_chat'
    );
  END IF;

  RETURN QUERY SELECT v_invoice_id, v_invoice_number, v_payment_number;
END;
$function$;