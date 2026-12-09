CREATE OR REPLACE FUNCTION public._term_teaching_weeks(p_term_id uuid)
RETURNS TABLE(wk int, wstart date, wend date) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH t AS (SELECT start_date s, end_date e, total_weeks tw FROM term_calendars WHERE id = p_term_id),
  m AS (SELECT gs::date mon FROM t, generate_series(t.s, t.e, interval '7 days') gs),
  k AS (SELECT m.mon FROM m, t WHERE NOT EXISTS (SELECT 1 FROM term_breaks b WHERE b.term_id = p_term_id
          AND b.start_date <= m.mon AND b.end_date >= LEAST(m.mon + 4, t.e))),
  n AS (SELECT row_number() OVER (ORDER BY mon)::int wk, mon wstart, LEAST(mon + 6, (SELECT e FROM t)) wend FROM k)
  SELECT n.wk, n.wstart, n.wend FROM n, t WHERE t.tw IS NULL OR t.tw <= 0 OR n.wk <= t.tw ORDER BY n.wk;
$$;

-- Recalculate saved coverage dates for class lines in terms not starting on Monday
UPDATE public.invoice_items ii SET metadata = ii.metadata || jsonb_build_object(
    'coverage_start', (SELECT wstart FROM _term_teaching_weeks(tc.id) WHERE wk = (ii.metadata->'coverage_weeks'->>0)::int),
    'coverage_end', (SELECT wend FROM _term_teaching_weeks(tc.id) WHERE wk = (ii.metadata->'coverage_weeks'->>1)::int))
FROM term_calendars tc
WHERE tc.id::text = ii.metadata->>'term_id'
  AND extract(isodow FROM tc.start_date) <> 1
  AND jsonb_typeof(ii.metadata->'coverage_weeks') = 'array'
  AND EXISTS (SELECT 1 FROM _term_teaching_weeks(tc.id) WHERE wk = (ii.metadata->'coverage_weeks'->>1)::int);