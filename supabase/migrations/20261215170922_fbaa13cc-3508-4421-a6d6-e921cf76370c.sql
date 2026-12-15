CREATE OR REPLACE FUNCTION public.get_submission_deletion_request_context(p_ids uuid[])
RETURNS TABLE(
  request_id uuid,
  student_id uuid,
  invoice_id uuid,
  invoice_number text,
  invoice_status text,
  invoice_total numeric,
  invoice_paid numeric,
  invoice_balance numeric,
  branch_name text,
  details jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  r public.submission_deletion_requests%ROWTYPE;
  v_student uuid;
  v_invoice_student uuid;
  v_inv uuid;
  v_branch text;
  v_invoice_branch text;
  v_details jsonb;
BEGIN
  IF NOT public.is_superadmin(auth.jwt() ->> 'email') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  FOR r IN
    SELECT * FROM public.submission_deletion_requests
    WHERE id = ANY(p_ids)
    ORDER BY created_at DESC
  LOOP
    request_id := r.id;
    v_student := NULL;
    v_invoice_student := NULL;
    v_inv := r.invoice_id;
    v_branch := NULL;
    v_invoice_branch := NULL;
    v_details := NULL;

    IF r.source = 'grading_registration' THEN
      SELECT
        gr.student_id,
        COALESCE(r.invoice_id, ii.invoice_id),
        gr.branch_id,
        jsonb_build_object(
          'current_belt', gr.current_belt,
          'target_belt', gr.target_belt,
          'grading_date', gs.grading_date,
          'start_time', gs.start_time,
          'end_time', gs.end_time,
          'slot_title', gs.title,
          'slot_kind', gs.slot_kind,
          'remark', gr.remark,
          'term_name', tc.name,
          'term_year', tc.year,
          'term_number', tc.term_number
        )
      INTO v_student, v_inv, v_branch, v_details
      FROM public.grading_registrations gr
      LEFT JOIN public.invoice_items ii ON ii.id = gr.invoice_item_id
      LEFT JOIN public.grading_slots gs ON gs.id = gr.grading_slot_id
      LEFT JOIN public.term_calendars tc ON tc.id = gr.term_id
      WHERE gr.id = r.record_id;

    ELSIF r.source = 'grading' THEN
      SELECT
        s.matched_student_id,
        COALESCE(r.invoice_id, s.matched_invoice_id),
        s.branch_id,
        jsonb_build_object(
          'current_belt', s.current_belt,
          'product_name', pr.name,
          'grading_date', gs.grading_date,
          'start_time', gs.start_time,
          'end_time', gs.end_time,
          'slot_title', gs.title,
          'slot_kind', gs.slot_kind,
          'remark', s.remark,
          'result', s.result
        )
      INTO v_student, v_inv, v_branch, v_details
      FROM public.grading_payment_submissions s
      LEFT JOIN public.products pr ON pr.id = s.resolved_product_id
      LEFT JOIN public.grading_slots gs ON gs.id = s.resolved_grading_slot_id
      WHERE s.id = r.record_id;

    ELSIF r.source = 'competition' THEN
      SELECT
        s.matched_student_id,
        COALESCE(r.invoice_id, s.matched_invoice_id),
        s.branch_id,
        jsonb_build_object(
          'current_belt', s.current_belt,
          'event_name', e.name,
          'competition_at', s.competition_at,
          'reporting_at', s.reporting_at,
          'court', s.court,
          'categories', (
            SELECT jsonb_agg(p.name ORDER BY p.name)
            FROM public.products p
            WHERE p.id = ANY(s.category_product_ids)
          ),
          'extra_lines', s.extra_lines
        )
      INTO v_student, v_inv, v_branch, v_details
      FROM public.competition_payment_submissions s
      LEFT JOIN public.competition_events e ON e.id = s.event_id
      WHERE s.id = r.record_id;

    ELSIF r.source = 'seminar' THEN
      SELECT
        s.matched_student_id,
        COALESCE(r.invoice_id, s.matched_invoice_id),
        s.branch_id,
        jsonb_build_object(
          'current_belt', s.current_belt,
          'event_name', e.name,
          'package_label', s.package_label,
          'session_dates', to_jsonb(s.session_dates),
          'discount_amount', s.discount_amount
        )
      INTO v_student, v_inv, v_branch, v_details
      FROM public.seminar_payment_submissions s
      LEFT JOIN public.seminar_events e ON e.id = s.event_id
      WHERE s.id = r.record_id;

    ELSIF r.source = 'guards' THEN
      SELECT
        s.matched_student_id,
        COALESCE(r.invoice_id, s.invoice_id),
        s.branch_id,
        jsonb_build_object(
          'items', s.items,
          'gender', s.gender,
          'variant_selections', s.variant_selections,
          'collected', s.collected
        )
      INTO v_student, v_inv, v_branch, v_details
      FROM public.guards_purchases s
      WHERE s.id = r.record_id;

    ELSIF r.source = 'school_fees' THEN
      SELECT
        s.matched_student_id,
        COALESCE(r.invoice_id, s.matched_invoice_id),
        s.branch_id,
        jsonb_build_object(
          'category', s.category,
          'items', s.items
        )
      INTO v_student, v_inv, v_branch, v_details
      FROM public.public_chat_payment_submissions s
      WHERE s.id = r.record_id;
    END IF;

    student_id := v_student;
    invoice_id := v_inv;
    invoice_number := NULL;
    invoice_status := NULL;
    invoice_total := NULL;
    invoice_paid := NULL;
    invoice_balance := NULL;

    IF v_inv IS NOT NULL THEN
      SELECT
        i.invoice_number,
        i.status,
        i.total_amount,
        i.amount_paid,
        i.balance_due,
        i.student_id,
        i.branch_id::text
      INTO
        invoice_number,
        invoice_status,
        invoice_total,
        invoice_paid,
        invoice_balance,
        v_invoice_student,
        v_invoice_branch
      FROM public.invoices i
      WHERE i.id = v_inv;
    END IF;

    student_id := COALESCE(student_id, v_invoice_student);
    v_branch := COALESCE(v_branch, v_invoice_branch);
    branch_name := NULL;
    IF v_branch IS NOT NULL THEN
      SELECT b.name INTO branch_name FROM public.branches b WHERE b.id::text = v_branch;
    END IF;
    details := v_details;
    RETURN NEXT;
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_submission_deletion_request_context(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_submission_deletion_request_context(uuid[]) TO authenticated;