CREATE OR REPLACE FUNCTION public._term_coverage_set(p_student_ids uuid[], p_term_ids uuid[])
RETURNS TABLE(student_id uuid, term_id uuid, has_line boolean, paid_weeks integer, required_weeks integer, term_weeks integer, covered_from date, covered_until date, paid_today boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  -- Set-based mirror of _term_coverage / _term_payment_status for many (student, term) pairs at once.
  WITH pairs AS (
    SELECT DISTINCT u.sid, u.tid FROM unnest(p_student_ids, p_term_ids) AS u(sid, tid)
    WHERE u.sid IS NOT NULL AND u.tid IS NOT NULL
  ), pt AS (
    SELECT pr.sid, pr.tid, t.start_date, t.end_date, t.branch_id AS term_branch,
      COALESCE(t.total_weeks, GREATEST(1, CEIL((t.end_date - t.start_date + 1)::numeric / 7)::int)) AS tw,
      s.created_at::date AS joined
    FROM pairs pr JOIN term_calendars t ON t.id = pr.tid
    LEFT JOIN students s ON s.id = pr.sid
  ), items AS MATERIALIZED (
    SELECT i.student_id AS isid, i.status AS raw_status, lower(coalesce(i.status,'')) AS st, i.issue_date,
      coalesce(ii.metadata->>'term_id', p.term_id::text) AS term_txt,
      COALESCE(p.is_adhoc_lesson,false) AS adhoc,
      CASE WHEN COALESCE(p.is_adhoc_lesson,false) THEN false ELSE COALESCE((ii.metadata->>'refunded')::boolean, false) END AS refunded,
      CASE WHEN COALESCE(p.is_adhoc_lesson,false) THEN 0
           WHEN ii.metadata->>'payment_plan' = 'four_weeks' THEN COALESCE(NULLIF(ii.metadata->>'weeks','')::int, 4)
           ELSE COALESCE(NULLIF(ii.metadata->>'weeks','')::int, CEIL(COALESCE(ii.quantity,0))::int) END AS weeks,
      CASE WHEN COALESCE(p.is_adhoc_lesson,false) THEN NULL ELSE NULLIF(ii.metadata->>'coverage_start','')::date END AS cov_start,
      CASE WHEN COALESCE(p.is_adhoc_lesson,false) THEN NULL ELSE NULLIF(ii.metadata->>'coverage_end','')::date END AS cov_end,
      CASE WHEN jsonb_typeof(ii.metadata->'valid_branch_ids') = 'array' THEN ii.metadata->'valid_branch_ids' END AS vb
    FROM invoices i JOIN invoice_items ii ON ii.invoice_id = i.id
    JOIN products p ON p.id = ii.product_id JOIN product_categories pc ON pc.id = p.category_id
    WHERE pc.name = 'Classes' AND i.student_id IN (SELECT sid FROM pairs)
  ), m AS (
    SELECT pt.sid, pt.tid, it.*,
      (it.term_txt = pt.tid::text) AS exact,
      (it.term_txt = pt.tid::text) OR (it.vb IS NOT NULL AND it.vb ? pt.term_branch
        AND EXISTS (SELECT 1 FROM term_calendars ot WHERE ot.id::text = it.term_txt AND ot.start_date = pt.start_date)) AS in_term,
      (it.raw_status IN ('paid','verified') AND it.issue_date < pt.start_date) AS prior_paid
    FROM pt JOIN items it ON it.isid = pt.sid
  ), agg AS (
    SELECT m.sid, m.tid,
      COALESCE(bool_or(m.exact AND m.st NOT IN ('cancelled','void')), false) AS has_line,
      MIN(m.issue_date) FILTER (WHERE m.exact AND NOT m.adhoc AND m.raw_status IN ('paid','verified')) AS v_first,
      COALESCE(SUM(m.weeks) FILTER (WHERE m.in_term AND NOT m.adhoc AND m.raw_status IN ('paid','verified')), 0)::int AS v_paid,
      COALESCE(SUM(m.weeks) FILTER (WHERE m.in_term AND NOT m.adhoc AND NOT m.refunded AND m.st IN ('paid','verified') AND m.cov_start IS NULL), 0)::int AS v_legacy,
      MAX(m.cov_end) FILTER (WHERE m.in_term AND NOT m.adhoc AND NOT m.refunded AND m.st IN ('paid','verified')) AS v_rmax,
      COALESCE(bool_or(CURRENT_DATE BETWEEN m.cov_start AND COALESCE(m.cov_end, m.cov_start + 6))
        FILTER (WHERE m.in_term AND NOT m.adhoc AND NOT m.refunded AND m.st IN ('paid','verified')), false) AS v_today,
      COALESCE(bool_or(m.prior_paid), false) AS prior_paid
    FROM m GROUP BY m.sid, m.tid
  ), f AS (
    SELECT pt.*, COALESCE(a.has_line,false) AS has_line, COALESCE(a.v_paid,0) AS v_paid, COALESCE(a.v_legacy,0) AS v_legacy,
      a.v_rmax, COALESCE(a.v_today,false) AS v_today,
      CASE WHEN a.v_first IS NOT NULL AND a.v_first > pt.start_date AND pt.joined > pt.start_date AND NOT COALESCE(a.prior_paid,false)
           THEN LEAST(a.v_first, pt.end_date) ELSE pt.start_date END AS v_from
    FROM pt LEFT JOIN agg a ON a.sid = pt.sid AND a.tid = pt.tid
  ), r AS (
    SELECT f.*, GREATEST(1, LEAST(f.tw, CEIL((f.end_date - f.v_from + 1)::numeric / 7)::int)) AS v_req FROM f
  )
  SELECT r.sid, r.tid, r.has_line, r.v_paid, r.v_req, r.tw, r.v_from,
    CASE WHEN r.v_paid <= 0 THEN NULL
         WHEN r.v_paid >= r.v_req THEN r.end_date
         WHEN r.v_legacy > 0 THEN GREATEST(LEAST(r.end_date, r.v_from + r.v_legacy * 7 - 1), r.v_rmax)
         ELSE LEAST(r.end_date, r.v_rmax) END,
    r.v_paid > 0 AND (r.v_paid >= r.v_req OR r.v_today OR (r.v_legacy > 0 AND CURRENT_DATE <= LEAST(r.end_date, r.v_from + r.v_legacy * 7 - 1)))
  FROM r;
$function$;
REVOKE ALL ON FUNCTION public._term_coverage_set(uuid[], uuid[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_discount_override_mark_seen_many(p_password text, p_ids uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  PERFORM public._access_require_all(p_password);
  UPDATE invoice_discount_override_log SET seen_at = now(), seen_by = 'access' WHERE id = ANY(p_ids) AND seen_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION public.access_grading_override_mark_seen_many(p_password text, p_ids uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  PERFORM public._access_require_all(p_password);
  UPDATE grading_override_log SET seen_at = now(), seen_by = 'access' WHERE id = ANY(p_ids) AND seen_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;
GRANT EXECUTE ON FUNCTION public.access_discount_override_mark_seen_many(text, uuid[]) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.access_grading_override_mark_seen_many(text, uuid[]) TO anon, authenticated, service_role;