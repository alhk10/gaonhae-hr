-- 1. Terms always carry their number/year (filled from the name when missing)
CREATE OR REPLACE FUNCTION public._term_calendar_fill_number()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF NEW.term_number IS NULL THEN
    NEW.term_number := nullif(substring(coalesce(NEW.name,'') from '[Tt]erm\s*(\d)'),'')::int;
  END IF;
  IF NEW.year IS NULL THEN
    NEW.year := coalesce(nullif(substring(coalesce(NEW.name,'') from '(\d{4})'),'')::int, extract(year FROM NEW.start_date)::int);
  END IF;
  RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public._term_calendar_fill_number() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS term_calendar_fill_number ON public.term_calendars;
CREATE TRIGGER term_calendar_fill_number BEFORE INSERT OR UPDATE ON public.term_calendars
  FOR EACH ROW EXECUTE FUNCTION public._term_calendar_fill_number();

-- 2. A joined grading line is stamped with the slot's own term, date only as fallback
DO $do$
DECLARE d text;
  v_old text := 'SELECT id INTO v_term FROM term_calendars WHERE branch_id::text = v_branch AND v_slot.grading_date BETWEEN start_date AND end_date ORDER BY start_date DESC LIMIT 1;';
  v_new text := 'v_term := coalesce(
    (SELECT id FROM term_calendars WHERE branch_id::text = v_branch AND v_slot.grading_year IS NOT NULL AND v_slot.grading_term IS NOT NULL
        AND year = v_slot.grading_year
        AND coalesce(term_number, nullif(substring(name from ''[Tt]erm\s*(\d)''),'''')::int) = v_slot.grading_term
      ORDER BY start_date DESC LIMIT 1),
    (SELECT id FROM term_calendars WHERE branch_id::text = v_branch AND v_slot.grading_date BETWEEN start_date AND end_date ORDER BY start_date DESC LIMIT 1));';
BEGIN
  d := pg_get_functiondef('public._hello_link_grading_item(uuid)'::regprocedure);
  IF position(v_old in d) = 0 THEN RAISE EXCEPTION '_hello_link_grading_item: term lookup not found'; END IF;
  EXECUTE replace(d, v_old, v_new);
END $do$;

-- 3. Progress report: grading payment counts only for the term its grading belongs to; add current belt
CREATE OR REPLACE FUNCTION public.access_progress_report(p_password text, p_branch_id text, p_term_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public._access_branch_check_read(p_password, p_branch_id);
  RETURN coalesce((
    SELECT jsonb_agg(x ORDER BY x->>'name') FROM (
      SELECT jsonb_build_object(
        'name', upper(trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,''))),
        'dob', s.date_of_birth, 'has_card', c.id IS NOT NULL, 'current_belt', s.current_belt,
        'term_label', c.term_label, 'report_date', c.report_date, 'belt', coalesce(c.belt_snapshot, s.current_belt), 'age', c.age_snapshot,
        'ratings', coalesce(c.ratings,'{}'::jsonb), 'grading_readiness', c.grading_readiness, 'comments', NULL,
        'paid_date', pay.paid_date, 'paid_amount', pay.paid_amount,
        'attendance', (SELECT jsonb_build_object(
             'attended', count(*) FILTER (WHERE lb.status='attended'),
             'absent', count(*) FILTER (WHERE lb.status='absent'),
             'booked', count(*) FILTER (WHERE lb.status='booked'),
             'total', count(*) FILTER (WHERE lb.status IN ('attended','absent','booked')),
             'marks', coalesce(jsonb_object_agg(lb.lesson_date::text, lb.status) FILTER (WHERE lb.status IN ('attended','absent')), '{}'::jsonb))
           FROM lesson_bookings lb
           WHERE lb.student_id = s.id AND (lb.term_id = ANY(p_term_ids)
             OR EXISTS (SELECT 1 FROM term_calendars t WHERE t.id = ANY(p_term_ids) AND lb.lesson_date BETWEEN t.start_date AND t.end_date)))
      ) x
      FROM students s
      LEFT JOIN LATERAL (SELECT * FROM student_progress_cards pc WHERE pc.student_id = s.id AND pc.term_calendar_id = ANY(p_term_ids) ORDER BY pc.report_date DESC LIMIT 1) c ON true
      LEFT JOIN LATERAL (
        SELECT max(coalesce(p.verified_at::date, p.payment_date)) AS paid_date, sum(p.amount) AS paid_amount
        FROM payments p WHERE p.id IN (
          SELECT DISTINCT p2.id
          FROM grading_registrations gr
          JOIN grading_slots gs ON gs.id = gr.grading_slot_id
          JOIN (SELECT t.id, t.start_date, t.end_date,
                  coalesce(t.year, nullif(substring(t.name from '(\d{4})'),'')::int) AS yr,
                  coalesce(t.term_number, nullif(substring(t.name from '[Tt]erm\s*(\d)'),'')::int) AS tm
                FROM term_calendars t WHERE t.id = ANY(p_term_ids)) tc
            ON (gr.term_id = tc.id OR gr.term_id IS NULL)
            -- same rule as _grading_ready_state: the slot's own year/term decides; date only when either side lacks one
            AND CASE WHEN gs.grading_year IS NOT NULL AND gs.grading_term IS NOT NULL AND tc.yr IS NOT NULL AND tc.tm IS NOT NULL
                     THEN gs.grading_year = tc.yr AND gs.grading_term = tc.tm
                     ELSE gs.grading_date BETWEEN tc.start_date AND tc.end_date END
          JOIN invoice_items ii ON ii.id = gr.invoice_item_id
          JOIN invoices i ON i.id = ii.invoice_id AND lower(coalesce(i.status,'')) IN ('paid','verified')
          JOIN payments p2 ON p2.invoice_id = i.id AND lower(coalesce(p2.verification_status,'')) = 'verified'
          WHERE gr.student_id = s.id)
      ) pay ON true
      WHERE s.branch_id = p_branch_id AND lower(coalesce(s.status,'')) = 'active' AND NOT coalesce(s.is_employee, false)
    ) q), '[]'::jsonb);
END $function$;