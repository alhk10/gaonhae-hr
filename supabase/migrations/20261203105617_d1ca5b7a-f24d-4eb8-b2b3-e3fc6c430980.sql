DO $$
DECLARE r record; d text; n text;
BEGIN
  FOR r IN SELECT oid FROM pg_proc WHERE pronamespace='public'::regnamespace
    AND proname IN ('get_public_student_directory','get_public_student_profile','get_access_student_payment_summary') LOOP
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, 'ORDER BY (\w+\.)?branch_id,\s*(\w+\.)?start_date DESC',
      'ORDER BY \1branch_id, (current_date BETWEEN \2start_date AND \2end_date) DESC, (\2start_date <= current_date) DESC, CASE WHEN \2start_date <= current_date THEN \2start_date END DESC NULLS LAST, \2start_date ASC', 'gi');
    IF n = d THEN RAISE EXCEPTION 'pattern not found in %', r.oid::regprocedure; END IF;
    EXECUTE n;
  END LOOP;
END $$;

-- Move grading registrations wrongly saved on future terms to the branch's current term
WITH cur AS (
  SELECT DISTINCT ON (branch_id) id, branch_id FROM term_calendars WHERE is_active
  ORDER BY branch_id, (current_date BETWEEN start_date AND end_date) DESC, (start_date <= current_date) DESC,
    CASE WHEN start_date <= current_date THEN start_date END DESC NULLS LAST, start_date ASC
), bad AS (
  SELECT gr.id, gr.student_id, gr.ready_for_grading, gr.fee_override, cur.id AS new_term
  FROM grading_registrations gr JOIN term_calendars t ON t.id = gr.term_id
  JOIN cur ON cur.branch_id = t.branch_id
  WHERE t.start_date > current_date AND cur.id <> t.id
), merged AS (
  UPDATE grading_registrations g SET ready_for_grading = g.ready_for_grading OR b.ready_for_grading,
    fee_override = g.fee_override OR b.fee_override
  FROM bad b WHERE g.student_id = b.student_id AND g.term_id = b.new_term AND g.id <> b.id
  RETURNING b.id AS bad_id
), del AS (
  DELETE FROM grading_registrations WHERE id IN (SELECT bad_id FROM merged) AND invoice_item_id IS NULL AND grading_slot_id IS NULL
  RETURNING id
)
UPDATE grading_registrations g SET term_id = b.new_term
FROM bad b WHERE g.id = b.id AND b.id NOT IN (SELECT bad_id FROM merged);