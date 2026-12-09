CREATE OR REPLACE FUNCTION public._term_teaching_weeks(p_term_id uuid)
 RETURNS TABLE(wk integer, wstart date, wend date)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH t AS (SELECT start_date s, end_date e, total_weeks tw,
                    CASE WHEN extract(isodow from start_date) = 1 THEN 4 ELSE 6 END span
             FROM term_calendars WHERE id = p_term_id),
  m AS (SELECT gs::date mon FROM t, generate_series(t.s, t.e, interval '7 days') gs),
  k AS (SELECT m.mon FROM m, t WHERE NOT EXISTS (SELECT 1 FROM term_breaks b WHERE b.term_id = p_term_id
          AND b.start_date <= m.mon AND b.end_date >= LEAST(m.mon + t.span, t.e))),
  n AS (SELECT row_number() OVER (ORDER BY mon)::int wk, mon wstart, LEAST(mon + 6, (SELECT e FROM t)) wend FROM k)
  SELECT n.wk, n.wstart, n.wend FROM n, t WHERE t.tw IS NULL OR t.tw <= 0 OR n.wk <= t.tw ORDER BY n.wk;
$function$;