CREATE OR REPLACE FUNCTION public.public_find_duplicate_students(p_criteria jsonb DEFAULT '{"name": true, "email": true, "phone": true, "dob_name": true}'::jsonb)
RETURNS TABLE(group_key text, match_reason text, student_id uuid, last_activity_at timestamptz, student_number text, first_name text, last_name text,
  email text, phone text, date_of_birth date, current_belt text, branch_id text, status text,
  invoices_count integer, enrollments_count integer, attendance_count integer, grading_count integer, detail text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH base AS MATERIALIZED (
    SELECT s.id,
           public._merge_norm_name(s.first_name, s.last_name) AS norm_name,
           public._merge_sorted_name(public._merge_norm_name(s.first_name, s.last_name)) AS sorted_name,
           right(regexp_replace(coalesce(s.phone,''), '\D', '', 'g'), 8) AS norm_phone,
           lower(trim(coalesce(s.email,''))) AS norm_email,
           s.date_of_birth AS dob
    FROM students s
  ),
  tok AS MATERIALIZED (
    SELECT DISTINCT b.id, w AS word FROM base b, regexp_split_to_table(regexp_replace(b.norm_name, '[^A-Z0-9 ]', ' ', 'g'), '\s+') w
    WHERE coalesce((p_criteria->>'similar_name')::boolean, false) AND length(w) >= 3
  ),
  cand AS MATERIALIZED (
    SELECT t1.id AS ida, t2.id AS idb FROM tok t1 JOIN tok t2 ON t1.word = t2.word AND t1.id < t2.id
    UNION
    SELECT a.id, b.id FROM base a JOIN base b ON a.dob = b.dob AND a.id < b.id
      WHERE coalesce((p_criteria->>'similar_name')::boolean, false)
    UNION
    SELECT a.id, b.id FROM base a JOIN base b ON a.norm_phone = b.norm_phone AND a.id < b.id
      WHERE coalesce((p_criteria->>'similar_name')::boolean, false) AND length(a.norm_phone) = 8
    UNION
    SELECT a.id, b.id FROM base a JOIN base b ON a.norm_email = b.norm_email AND a.id < b.id
      WHERE coalesce((p_criteria->>'similar_name')::boolean, false) AND a.norm_email <> ''
  ),
  sims AS MATERIALIZED (
    SELECT a.id AS ida, b.id AS idb, a.dob AS adob, b.dob AS bdob,
           (length(a.norm_phone) = 8 AND a.norm_phone = b.norm_phone) OR (a.norm_email <> '' AND a.norm_email = b.norm_email) AS contact,
           greatest(similarity(a.norm_name, b.norm_name), similarity(a.sorted_name, b.sorted_name)) AS sim
    FROM cand c JOIN base a ON a.id = c.ida JOIN base b ON b.id = c.idb
    WHERE a.norm_name <> b.norm_name AND length(a.norm_name) > 3 AND length(b.norm_name) > 3
  ),
  pairs AS (
    SELECT s.ida, s.idb, s.sim,
           CASE WHEN s.adob = s.bdob THEN 'same_dob'
                WHEN public._merge_dob_near(s.adob, s.bdob) THEN 'dob_near'
                WHEN s.contact THEN 'same_contact'
                ELSE 'name_only' END AS det
    FROM sims s WHERE s.sim >= 0.6
  ),
  grouped AS (
    SELECT 'name:'||b.norm_name AS gk, 'name'::text AS reason, b.id, NULL::text AS det
    FROM base b
    WHERE coalesce((p_criteria->>'name')::boolean,false) AND length(trim(b.norm_name)) > 1
      AND b.norm_name IN (SELECT x.norm_name FROM base x GROUP BY x.norm_name HAVING count(*) > 1)
    UNION ALL
    SELECT 'phone:'||b.norm_phone, 'phone', b.id, NULL
    FROM base b
    WHERE coalesce((p_criteria->>'phone')::boolean,false) AND length(b.norm_phone) = 8
      AND b.norm_phone IN (SELECT x.norm_phone FROM base x WHERE length(x.norm_phone)=8 GROUP BY x.norm_phone HAVING count(*) > 1)
    UNION ALL
    SELECT 'email:'||b.norm_email, 'email', b.id, NULL
    FROM base b
    WHERE coalesce((p_criteria->>'email')::boolean,false) AND b.norm_email <> ''
      AND b.norm_email IN (SELECT x.norm_email FROM base x WHERE x.norm_email<>'' GROUP BY x.norm_email HAVING count(*) > 1)
    UNION ALL
    SELECT 'dob:'||b.dob::text||'|'||b.norm_name, 'dob_name', b.id, NULL
    FROM base b
    WHERE coalesce((p_criteria->>'dob_name')::boolean,false) AND b.dob IS NOT NULL AND length(trim(b.norm_name))>1
      AND (b.dob, b.norm_name) IN (SELECT x.dob, x.norm_name FROM base x WHERE x.dob IS NOT NULL GROUP BY 1,2 HAVING count(*) > 1)
    UNION ALL
    SELECT 'similar:'||p.ida::text||':'||p.idb::text, 'similar_name', u.id, p.det
    FROM pairs p CROSS JOIN LATERAL (VALUES (p.ida), (p.idb)) u(id)
    WHERE p.det <> 'name_only' OR p.sim >= 0.75
  ),
  g2 AS MATERIALIZED (SELECT * FROM grouped)
  SELECT g.gk, g.reason, r.student_id, r.last_activity_at, r.student_number, r.first_name, r.last_name, r.email, r.phone,
         r.date_of_birth, r.current_belt, r.branch_id, r.status,
         r.invoices_count, r.enrollments_count, r.attendance_count, r.grading_count, g.det
  FROM g2 g
  JOIN public._merge_student_rows((SELECT array_agg(DISTINCT gg.id) FROM g2 gg)) r ON r.student_id = g.id;
END $$;