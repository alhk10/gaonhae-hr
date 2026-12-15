CREATE OR REPLACE FUNCTION public.get_access_student_payment_summary(p_branch_id text DEFAULT NULL::text)
 RETURNS TABLE(branch_id text, branch_name text, current_count integer, paid_count integer, unpaid_count integer, no_invoice_count integer)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  -- Same statuses as _term_payment_status, computed for all students at once via _term_coverage_set.
  WITH current_terms AS (
    SELECT DISTINCT ON (t.branch_id) t.id, t.branch_id
    FROM term_calendars t WHERE t.is_active
    ORDER BY t.branch_id, (current_date BETWEEN t.start_date AND t.end_date) DESC, (t.start_date <= current_date) DESC, CASE WHEN t.start_date <= current_date THEN t.start_date END DESC NULLS LAST, t.start_date ASC
  ), cur AS MATERIALIZED (
    SELECT s.id AS sid, s.branch_id AS bid, ct.id AS tid
    FROM students s LEFT JOIN current_terms ct ON ct.branch_id = s.branch_id
    WHERE lower(coalesce(s.status,'')) IN ('active','trial') AND NOT s.is_employee
      AND (p_branch_id IS NULL OR s.branch_id = p_branch_id)
  ), cov AS (
    SELECT c.* FROM public._term_coverage_set(
      (SELECT array_agg(sid) FROM cur WHERE tid IS NOT NULL),
      (SELECT array_agg(tid) FROM cur WHERE tid IS NOT NULL)) c
  ), st AS (
    SELECT cur.bid,
      CASE WHEN cur.tid IS NULL THEN NULL
           WHEN NOT COALESCE(cov.has_line, false) THEN 'none'
           WHEN COALESCE(cov.paid_today, false) THEN 'paid' ELSE 'unpaid' END AS ps
    FROM cur LEFT JOIN cov ON cov.student_id = cur.sid AND cov.term_id = cur.tid
  )
  SELECT st.bid, b.name, count(*)::int,
    count(*) FILTER (WHERE ps = 'paid')::int,
    count(*) FILTER (WHERE ps = 'unpaid')::int,
    count(*) FILTER (WHERE ps IS NULL OR ps = 'none')::int
  FROM st LEFT JOIN branches b ON b.id = st.bid
  GROUP BY st.bid, b.name ORDER BY b.name;
$function$;

CREATE OR REPLACE FUNCTION public.get_public_student_counts_by_month(p_year integer)
 RETURNS TABLE(branch_name text, month integer, student_count integer)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH yt AS MATERIALIZED (
    SELECT id FROM term_calendars
    WHERE start_date <= make_date(p_year,12,31) AND end_date >= make_date(p_year,1,1)
  ), st AS MATERIALIZED (
    SELECT DISTINCT i.student_id, coalesce(ii.metadata->>'term_id', p.term_id::text)::uuid AS term_id
    FROM invoices i
    JOIN invoice_items ii ON ii.invoice_id = i.id
    JOIN products p ON p.id = ii.product_id
    JOIN product_categories pc ON pc.id = p.category_id
    WHERE pc.name = 'Classes' AND COALESCE(p.is_adhoc_lesson,false) = false
      AND COALESCE(p.name,'') NOT IN ('Trial Lesson','Ad-Hoc Lesson')
      AND i.status IN ('paid','verified') AND i.student_id IS NOT NULL
      AND coalesce(ii.metadata->>'term_id', p.term_id::text)::uuid IN (SELECT id FROM yt)
  ), cov AS MATERIALIZED (
    SELECT c.student_id, c.term_id, c.covered_from, c.covered_until
    FROM public._term_coverage_set((SELECT array_agg(student_id) FROM st), (SELECT array_agg(term_id) FROM st)) c
  ), lessons AS (
    SELECT cov.student_id, d::date AS d,
      cov.covered_until IS NOT NULL AND d::date BETWEEN cov.covered_from AND cov.covered_until AS covered
    FROM cov JOIN term_calendars t ON t.id = cov.term_id
    CROSS JOIN LATERAL generate_series(t.start_date, t.end_date, interval '7 days') d
    WHERE NOT EXISTS (SELECT 1 FROM term_breaks tb WHERE tb.term_id = t.id AND d::date BETWEEN tb.start_date AND tb.end_date)
  ), per_month AS (
    SELECT student_id, EXTRACT(MONTH FROM d)::int m
    FROM lessons WHERE EXTRACT(YEAR FROM d)::int = p_year
    GROUP BY student_id, EXTRACT(MONTH FROM d)
    HAVING count(*) FILTER (WHERE covered) * 2 > count(*)
  )
  SELECT COALESCE(NULLIF(b.name,''),'—'), pm.m, COUNT(DISTINCT pm.student_id)::int
  FROM per_month pm JOIN students s ON s.id = pm.student_id
  LEFT JOIN branches b ON b.id = s.branch_id
  WHERE NOT COALESCE(s.is_employee,false)
  GROUP BY 1, 2 ORDER BY 1, 2;
$function$;