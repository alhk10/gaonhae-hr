CREATE OR REPLACE FUNCTION public.hello_membership_offer(p_session_id uuid, p_student_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_branch text;
  v_country text;
  v_line record;
BEGIN
  IF NOT _validate_public_chat_session(p_session_id, p_student_id, NULL) THEN
    RAISE EXCEPTION 'Invalid chat session';
  END IF;
  PERFORM _prepay_cleanup(NULL);

  SELECT s.branch_id, b.country
    INTO v_branch, v_country
  FROM students s
  LEFT JOIN branches b ON b.id = s.branch_id
  WHERE s.id = p_student_id;

  IF lower(coalesce(v_country,'')) <> 'singapore' THEN
    RETURN jsonb_build_object('eligible', false, 'needs_payment', false, 'paid', false);
  END IF;
  IF _membership_exempt(p_student_id) THEN
    RETURN jsonb_build_object('eligible', false, 'needs_payment', false, 'paid', false, 'exempt', true);
  END IF;

  SELECT l.item_id, l.invoice_id, l.tier,
         (l.paid AND coalesce(i.balance_due, 0) <= 0.009) AS is_paid,
         i.invoice_number, i.balance_due
    INTO v_line
  FROM _membership_live_lines(p_student_id) l
  JOIN invoices i ON i.id = l.invoice_id
  WHERE l.yr = 2027
  ORDER BY (l.paid AND coalesce(i.balance_due, 0) <= 0.009) DESC, l.created_at
  LIMIT 1;

  IF v_line.item_id IS NOT NULL THEN
    IF v_line.is_paid THEN
      RETURN jsonb_build_object(
        'eligible', false, 'needs_payment', false, 'paid', true,
        'tier', v_line.tier, 'invoice_id', v_line.invoice_id,
        'invoice_number', v_line.invoice_number
      );
    END IF;
    RETURN jsonb_build_object(
      'eligible', false, 'needs_payment', true, 'paid', false,
      'tier', v_line.tier, 'open_invoice_id', v_line.invoice_id,
      'open_invoice_number', v_line.invoice_number,
      'open_balance_due', v_line.balance_due
    );
  END IF;

  RETURN jsonb_build_object(
    'eligible', true, 'needs_payment', true, 'paid', false,
    'options', (
      SELECT jsonb_agg(jsonb_build_object('tier', t, 'price', _membership_price(v_branch, t), 'product_id', pr.id, 'product_name', pr.name) ORDER BY o)
      FROM unnest(ARRAY['basic','silver','gold','platinum']) WITH ORDINALITY AS x(t, o)
      JOIN products pr ON pr.metadata->>'membership_tier' = x.t
        AND (pr.metadata->>'membership_year')::int = 2027
        AND pr.is_active
    )
  );
END $function$;

CREATE OR REPLACE FUNCTION public.hello_add_membership(p_session_id uuid, p_student_id uuid, p_tier text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_country text;
  v_id uuid;
  v_line record;
BEGIN
  IF NOT public._validate_public_chat_session(p_session_id, p_student_id, NULL) THEN
    RAISE EXCEPTION 'Invalid chat session';
  END IF;
  SELECT b.country INTO v_country
  FROM students s
  LEFT JOIN branches b ON b.id = s.branch_id
  WHERE s.id = p_student_id;
  IF lower(coalesce(v_country,'')) <> 'singapore' THEN
    RAISE EXCEPTION 'Membership is for Singapore branches';
  END IF;
  IF public._membership_exempt(p_student_id) THEN
    RAISE EXCEPTION 'Membership is not required for this student';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('membership:' || p_student_id::text, 0));

  SELECT l.invoice_id,
         (l.paid AND coalesce(i.balance_due, 0) <= 0.009) AS is_paid
    INTO v_line
  FROM public._membership_live_lines(p_student_id) l
  JOIN public.invoices i ON i.id = l.invoice_id
  WHERE l.yr = 2027
  ORDER BY (l.paid AND coalesce(i.balance_due, 0) <= 0.009) DESC, l.created_at
  LIMIT 1;

  IF v_line.invoice_id IS NOT NULL THEN
    IF v_line.is_paid THEN
      RAISE EXCEPTION 'A 2027 membership is already on record';
    END IF;
    RETURN (
      SELECT jsonb_build_object(
        'invoice_id', id, 'invoice_number', invoice_number,
        'balance_due', balance_due, 'existing', true
      )
      FROM public.invoices
      WHERE id = v_line.invoice_id
    );
  END IF;

  -- A deliberate standalone purchase does not require Term 1 to be paid.
  v_id := public._membership_own_invoice(p_student_id, p_tier, NULL);
  RETURN (
    SELECT jsonb_build_object(
      'invoice_id', id, 'invoice_number', invoice_number,
      'balance_due', balance_due, 'existing', false
    )
    FROM public.invoices
    WHERE id = v_id
  );
END $function$;

REVOKE ALL ON FUNCTION public.hello_membership_offer(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.hello_add_membership(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hello_membership_offer(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hello_add_membership(uuid, uuid, text) TO anon, authenticated;
