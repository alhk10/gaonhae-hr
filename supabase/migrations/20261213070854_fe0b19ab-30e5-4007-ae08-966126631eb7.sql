-- ===== helpers =====
CREATE OR REPLACE FUNCTION public._merge_norm_name(p_first text, p_last text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT upper(btrim(regexp_replace(coalesce(p_first,'')||' '||coalesce(p_last,''), '\s+', ' ', 'g')))
$$;

CREATE OR REPLACE FUNCTION public._merge_sorted_name(p_name text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT coalesce(string_agg(w, ' ' ORDER BY w), '')
  FROM regexp_split_to_table(coalesce(p_name,''), '\s+') w WHERE w <> ''
$$;

CREATE OR REPLACE FUNCTION public._merge_name_sim(p_a text, p_b text)
RETURNS real LANGUAGE sql IMMUTABLE SET search_path TO 'public', 'extensions' AS $$
  SELECT greatest(similarity(p_a, p_b), similarity(public._merge_sorted_name(p_a), public._merge_sorted_name(p_b)))::real
$$;

CREATE OR REPLACE FUNCTION public._merge_dob_near(p_a date, p_b date)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT p_a IS NOT NULL AND p_b IS NOT NULL AND p_a <> p_b AND (
    (extract(year FROM p_a) = extract(year FROM p_b)
      AND extract(day FROM p_a) = extract(month FROM p_b)
      AND extract(month FROM p_a) = extract(day FROM p_b))
    OR (SELECT count(*) FROM generate_series(1,8) i
         WHERE substr(to_char(p_a,'DDMMYYYY'), i, 1) <> substr(to_char(p_b,'DDMMYYYY'), i, 1)) = 1)
$$;

CREATE OR REPLACE FUNCTION public._merge_student_rows(p_ids uuid[])
RETURNS TABLE(student_id uuid, last_activity_at timestamptz, student_number text, first_name text, last_name text,
  email text, phone text, date_of_birth date, current_belt text, branch_id text, status text,
  invoices_count integer, enrollments_count integer, attendance_count integer, grading_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.id,
    greatest(s.updated_at,
      coalesce((SELECT max(i.updated_at) FROM invoices i WHERE i.student_id = s.id), s.created_at),
      coalesce((SELECT max(lb.updated_at) FROM lesson_bookings lb WHERE lb.student_id = s.id), s.created_at),
      coalesce((SELECT max(g.created_at) FROM grading_registrations g WHERE g.student_id = s.id), s.created_at)),
    s.student_number, s.first_name, s.last_name, s.email, s.phone, s.date_of_birth, s.current_belt, s.branch_id::text, s.status::text,
    (SELECT count(*)::int FROM invoices i WHERE i.student_id = s.id),
    0,
    (SELECT count(*)::int FROM lesson_bookings lb WHERE lb.student_id = s.id AND lb.status IN ('attended','absent')),
    (SELECT count(*)::int FROM grading_registrations gr WHERE gr.student_id = s.id)
  FROM students s WHERE s.id = ANY(p_ids)
$$;

-- ===== manual search =====
CREATE OR REPLACE FUNCTION public.access_student_merge_search(p_password text, p_query text, p_dob date DEFAULT NULL)
RETURNS TABLE(student_id uuid, score real, last_activity_at timestamptz, student_number text, first_name text, last_name text,
  email text, phone text, date_of_birth date, current_belt text, branch_id text, status text,
  invoices_count integer, enrollments_count integer, attendance_count integer, grading_count integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions' AS $$
#variable_conflict use_column
DECLARE
  v_q text := upper(btrim(regexp_replace(coalesce(p_query,''), '\s+', ' ', 'g')));
  v_d text := regexp_replace(coalesce(p_query,''), '\D', '', 'g');
  v_ids uuid[]; v_scores jsonb;
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(), 'superadmin'), false) AND public._access_scope(p_password) IS NULL THEN
    RAISE EXCEPTION 'Staff password required';
  END IF;
  IF length(v_q) < 2 AND p_dob IS NULL THEN RETURN; END IF;

  SELECT array_agg(x.id ORDER BY x.sc DESC), jsonb_object_agg(x.id::text, x.sc)
    INTO v_ids, v_scores
  FROM (
    SELECT c.id, (
      greatest(
        CASE WHEN length(v_q) >= 2 THEN greatest(public._merge_name_sim(c.nn, v_q), word_similarity(v_q, c.nn),
                  CASE WHEN position(v_q IN c.nn) > 0 THEN 0.95 ELSE 0 END) ELSE 0 END,
        CASE WHEN length(v_q) >= 3 AND position(v_q IN upper(coalesce(c.student_number,''))) > 0 THEN 1 ELSE 0 END,
        CASE WHEN length(v_d) >= 4 AND (position(v_d IN regexp_replace(coalesce(c.phone,''), '\D', '', 'g')) > 0
              OR EXISTS (SELECT 1 FROM unnest(c.alt_phones) ap WHERE position(v_d IN regexp_replace(ap, '\D', '', 'g')) > 0)) THEN 0.9 ELSE 0 END,
        CASE WHEN length(v_q) >= 3 AND (position(v_q IN upper(coalesce(c.email,''))) > 0
              OR EXISTS (SELECT 1 FROM unnest(c.alt_emails) ae WHERE position(v_q IN upper(ae)) > 0)) THEN 0.9 ELSE 0 END
      ) + CASE WHEN p_dob IS NOT NULL AND c.date_of_birth = p_dob THEN 0.3
               WHEN p_dob IS NOT NULL AND public._merge_dob_near(c.date_of_birth, p_dob) THEN 0.15 ELSE 0 END
    )::real AS sc
    FROM (SELECT s.*, public._merge_norm_name(s.first_name, s.last_name) AS nn FROM students s) c
  ) x
  WHERE x.sc >= CASE WHEN length(v_q) >= 2 THEN 0.3 ELSE 0.1 END
    AND x.id IN (SELECT y.id FROM (
        SELECT c2.id FROM students c2) y);

  IF v_ids IS NULL THEN RETURN; END IF;
  v_ids := v_ids[1:30];

  RETURN QUERY
  SELECT r.student_id, (v_scores->>(r.student_id::text))::real, r.last_activity_at, r.student_number, r.first_name, r.last_name,
         r.email, r.phone, r.date_of_birth, r.current_belt, r.branch_id, r.status,
         r.invoices_count, r.enrollments_count, r.attendance_count, r.grading_count
  FROM public._merge_student_rows(v_ids) r
  ORDER BY (v_scores->>(r.student_id::text))::real DESC, r.last_activity_at DESC;
END $$;

-- ===== scan, now with similar names =====
DROP FUNCTION IF EXISTS public.public_find_duplicate_students(jsonb);
CREATE FUNCTION public.public_find_duplicate_students(p_criteria jsonb DEFAULT '{"name": true, "email": true, "phone": true, "dob_name": true}'::jsonb)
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
           right(regexp_replace(coalesce(s.phone,''), '\D', '', 'g'), 8) AS norm_phone,
           lower(trim(coalesce(s.email,''))) AS norm_email,
           s.date_of_birth AS dob
    FROM students s
  ),
  pairs AS (
    SELECT a.id AS ida, b.id AS idb,
           CASE WHEN a.dob = b.dob THEN 'same_dob'
                WHEN public._merge_dob_near(a.dob, b.dob) THEN 'dob_near'
                WHEN (length(a.norm_phone) = 8 AND a.norm_phone = b.norm_phone) OR (a.norm_email <> '' AND a.norm_email = b.norm_email) THEN 'same_contact'
                ELSE 'name_only' END AS det,
           public._merge_name_sim(a.norm_name, b.norm_name) AS sim
    FROM base a JOIN base b ON a.id < b.id
    WHERE coalesce((p_criteria->>'similar_name')::boolean, false)
      AND a.norm_name <> b.norm_name AND length(a.norm_name) > 3 AND length(b.norm_name) > 3
      AND public._merge_name_sim(a.norm_name, b.norm_name) >= 0.6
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
  )
  SELECT g.gk, g.reason, r.student_id, r.last_activity_at, r.student_number, r.first_name, r.last_name, r.email, r.phone,
         r.date_of_birth, r.current_belt, r.branch_id, r.status,
         r.invoices_count, r.enrollments_count, r.attendance_count, r.grading_count, g.det
  FROM grouped g
  JOIN public._merge_student_rows((SELECT array_agg(DISTINCT gg.id) FROM grouped gg)) r ON r.student_id = g.id;
END $$;

-- ===== what will be combined =====
CREATE OR REPLACE FUNCTION public._merge_preview(p_keep uuid, p_drops uuid[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_all uuid[] := array_prepend(p_keep, p_drops);
  v_counts jsonb; v_over jsonb := '[]'::jsonb; v_warn jsonb := '[]'::jsonb; r record; v_belt text; v_n int;
BEGIN
  v_counts := jsonb_build_object(
    'invoices', (SELECT count(*) FROM invoices WHERE student_id = ANY(p_drops)),
    'payments', (SELECT count(*) FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE i.student_id = ANY(p_drops)),
    'grading_registrations', (SELECT count(*) FROM grading_registrations WHERE student_id = ANY(p_drops)),
    'grading_results', (SELECT count(*) FROM student_grading_history WHERE student_id = ANY(p_drops)),
    'lesson_bookings', (SELECT count(*) FROM lesson_bookings WHERE student_id = ANY(p_drops)),
    'entitlements', (SELECT count(*) FROM entitlements WHERE student_id = ANY(p_drops)),
    'credits', (SELECT count(*) FROM student_credits WHERE student_id = ANY(p_drops)),
    'certificates', (SELECT count(*) FROM student_certificates WHERE student_id = ANY(p_drops)),
    'memberships', (SELECT count(*) FROM student_memberships WHERE student_id = ANY(p_drops)),
    'progress_cards', (SELECT count(*) FROM student_progress_cards WHERE student_id = ANY(p_drops)),
    'extra_branches', (SELECT count(*) FROM student_branches WHERE student_id = ANY(p_drops)),
    'bank_payers', (SELECT count(*) FROM bank_payer_aliases WHERE student_id = ANY(p_drops)),
    'sms_threads', (SELECT count(*) FROM sms_threads WHERE student_id = ANY(p_drops)),
    'submissions', (SELECT count(*) FROM grading_payment_submissions WHERE matched_student_id = ANY(p_drops))
                 + (SELECT count(*) FROM competition_payment_submissions WHERE matched_student_id = ANY(p_drops))
                 + (SELECT count(*) FROM seminar_payment_submissions WHERE matched_student_id = ANY(p_drops))
                 + (SELECT count(*) FROM guards_purchases WHERE matched_student_id = ANY(p_drops))
                 + (SELECT count(*) FROM public_chat_payment_submissions WHERE matched_student_id = ANY(p_drops)));

  FOR r IN
    SELECT coalesce(tc.name, 'Grading '||to_char(gs.grading_date,'DD/MM/YYYY'), 'Grading') AS label,
           (nullif(btrim(coalesce(a.result,'')),'') IS NOT NULL AND nullif(btrim(coalesce(b.result,'')),'') IS NOT NULL) AS both_result,
           (a.invoice_item_id IS NOT NULL AND b.invoice_item_id IS NOT NULL AND a.invoice_item_id <> b.invoice_item_id) AS paid_twice
    FROM grading_registrations a
    JOIN grading_registrations b ON a.id < b.id AND a.student_id <> b.student_id
      AND (a.grading_slot_id = b.grading_slot_id OR a.term_id = b.term_id)
    LEFT JOIN term_calendars tc ON tc.id = a.term_id
    LEFT JOIN grading_slots gs ON gs.id = a.grading_slot_id
    WHERE a.student_id = ANY(v_all) AND b.student_id = ANY(v_all)
  LOOP
    v_over := v_over || jsonb_build_object('kind','grading','both_result',r.both_result,'paid_twice',r.paid_twice,
      'text', r.label||': both records are registered for grading. They will be combined into one registration'
        || CASE WHEN r.both_result THEN '; both results stay in the grading history' ELSE '' END
        || CASE WHEN r.paid_twice THEN '. The grading fee was charged twice, so convert the second payment to credit after the merge' ELSE '' END || '.');
  END LOOP;

  FOR r IN
    SELECT coalesce(tc.name, 'A term') AS label
    FROM (SELECT DISTINCT i.student_id, coalesce(ii.metadata->>'term_id', p.term_id::text) AS tid
          FROM invoices i JOIN invoice_items ii ON ii.invoice_id = i.id
          JOIN products p ON p.id = ii.product_id JOIN product_categories pc ON pc.id = p.category_id
          WHERE i.student_id = ANY(v_all) AND pc.name = 'Classes' AND coalesce(p.is_adhoc_lesson,false) = false
            AND coalesce(ii.metadata->>'refunded','') <> 'true'
            AND lower(coalesce(i.status::text,'')) IN ('paid','verified','partially_paid','partial')) l
    LEFT JOIN term_calendars tc ON tc.id::text = l.tid
    WHERE l.tid IS NOT NULL
    GROUP BY l.tid, tc.name HAVING count(DISTINCT l.student_id) > 1
  LOOP
    v_over := v_over || jsonb_build_object('kind','class_fees',
      'text', r.label||': class fees were paid on more than one record. Both invoices are kept unchanged; refund one to credit after the merge if it was paid twice.');
  END LOOP;

  FOR r IN
    SELECT m.membership_year AS yr FROM student_memberships m WHERE m.student_id = ANY(v_all)
    GROUP BY m.membership_year HAVING count(*) > 1
  LOOP
    v_over := v_over || jsonb_build_object('kind','membership',
      'text', 'Membership '||r.yr||': more than one record has a membership. One is kept (paid first, then the higher tier); the other invoice stays for staff to review.');
  END LOOP;

  SELECT count(*) INTO v_n FROM lesson_bookings a JOIN lesson_bookings b
    ON a.student_id = p_keep AND b.student_id = ANY(p_drops) AND a.lesson_date = b.lesson_date
   AND a.timetable_id IS NOT DISTINCT FROM b.timetable_id AND a.status <> 'rejected';
  IF v_n > 0 THEN
    v_over := v_over || jsonb_build_object('kind','lessons',
      'text', v_n||' lesson'||CASE WHEN v_n = 1 THEN '' ELSE 's' END||' booked on both records for the same class and date: one is kept and the lesson charged for the other is returned.');
  END IF;

  SELECT count(*) INTO v_n FROM student_progress_cards a JOIN student_progress_cards b
    ON a.student_id = p_keep AND b.student_id = ANY(p_drops) AND a.term_calendar_id = b.term_calendar_id;
  IF v_n > 0 THEN
    v_over := v_over || jsonb_build_object('kind','progress_cards',
      'text', v_n||' progress card'||CASE WHEN v_n = 1 THEN '' ELSE 's' END||' exist on both records for the same term: the most recently updated one is kept.');
  END IF;

  FOR r IN
    SELECT trim(d.first_name||' '||coalesce(d.last_name,'')) AS nm, d.student_number
    FROM students d, students k
    WHERE k.id = p_keep AND d.id = ANY(p_drops)
      AND k.date_of_birth IS NOT NULL AND d.date_of_birth IS NOT NULL AND k.date_of_birth <> d.date_of_birth
      AND NOT public._merge_dob_near(k.date_of_birth, d.date_of_birth)
      AND NOT (lower(btrim(coalesce(k.email,''))) <> '' AND lower(btrim(coalesce(k.email,''))) = lower(btrim(coalesce(d.email,''))))
      AND NOT (length(right(regexp_replace(coalesce(k.phone,''),'\D','','g'),8)) = 8
               AND right(regexp_replace(coalesce(k.phone,''),'\D','','g'),8) = right(regexp_replace(coalesce(d.phone,''),'\D','','g'),8))
  LOOP
    v_warn := v_warn || jsonb_build_object('kind','looks_different',
      'text', upper(r.nm)||coalesce(' ('||r.student_number||')','')||' has a different birth date and no matching mobile or email. Check that this is the same person.');
  END LOOP;

  SELECT h.belt_to INTO v_belt FROM student_grading_history h
   WHERE h.student_id = ANY(v_all) AND lower(coalesce(h.result,'')) IN ('pass','double')
   ORDER BY h.grading_date DESC, h.created_at DESC LIMIT 1;
  IF v_belt IS NULL THEN
    SELECT s.current_belt INTO v_belt FROM students s WHERE s.id = ANY(v_all) AND s.current_belt IS NOT NULL
     ORDER BY (s.id = p_keep) DESC, s.updated_at DESC LIMIT 1;
  END IF;

  RETURN jsonb_build_object('counts', v_counts, 'overlaps', v_over, 'warnings', v_warn, 'suggested_belt', v_belt);
END $$;

CREATE OR REPLACE FUNCTION public.access_student_merge_preview(p_password text, p_keep_id uuid, p_drop_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(), 'superadmin'), false) AND public._access_scope(p_password) IS NULL THEN
    RAISE EXCEPTION 'Staff password required';
  END IF;
  IF p_keep_id IS NULL OR p_drop_ids IS NULL OR array_length(p_drop_ids,1) IS NULL OR p_keep_id = ANY(p_drop_ids) THEN
    RAISE EXCEPTION 'Select a record to keep and at least one to remove';
  END IF;
  RETURN public._merge_preview(p_keep_id, p_drop_ids);
END $$;

-- ===== request: accept staff-chosen values =====
CREATE OR REPLACE FUNCTION public.public_request_student_merge(p_keep_id uuid, p_drop_ids uuid[], p_actor text DEFAULT 'access'::text, p_snapshot jsonb DEFAULT '{}'::jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_id uuid; v_all uuid[]; v_ov jsonb; v_key text; v_val text; v_ok boolean; v_snap jsonb;
BEGIN
  IF p_keep_id IS NULL OR p_drop_ids IS NULL OR array_length(p_drop_ids,1) IS NULL THEN
    RAISE EXCEPTION 'Select a record to keep and at least one to remove';
  END IF;
  IF p_keep_id = ANY(p_drop_ids) THEN
    RAISE EXCEPTION 'The kept record cannot also be removed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_keep_id) THEN
    RAISE EXCEPTION 'Student to keep not found';
  END IF;
  IF (SELECT count(*) FROM students WHERE id = ANY(p_drop_ids)) <> array_length(p_drop_ids,1) THEN
    RAISE EXCEPTION 'One or more records to remove no longer exist';
  END IF;
  IF EXISTS (
    SELECT 1 FROM student_merge_requests r
    WHERE r.status = 'pending'
      AND (r.keep_id = p_keep_id OR r.keep_id = ANY(p_drop_ids)
           OR r.drop_ids && p_drop_ids OR p_keep_id = ANY(r.drop_ids))
  ) THEN
    RAISE EXCEPTION 'A merge request for one of these records is already pending approval';
  END IF;

  v_all := array_prepend(p_keep_id, p_drop_ids);
  v_snap := coalesce(p_snapshot, '{}'::jsonb);
  v_ov := coalesce(v_snap->'overrides', '{}'::jsonb);
  IF jsonb_typeof(v_ov) <> 'object' THEN RAISE EXCEPTION 'Invalid field choices'; END IF;

  FOR v_key, v_val IN SELECT * FROM jsonb_each_text(v_ov) LOOP
    IF v_key NOT IN ('first_name','last_name','date_of_birth','current_belt','branch_id','phone','email') THEN
      RAISE EXCEPTION 'Field % cannot be chosen in a merge', v_key;
    END IF;
    v_val := nullif(btrim(coalesce(v_val,'')), '');
    SELECT EXISTS (
      SELECT 1 FROM students s WHERE s.id = ANY(v_all) AND CASE v_key
        WHEN 'first_name' THEN upper(btrim(coalesce(s.first_name,''))) = upper(coalesce(v_val,''))
        WHEN 'last_name' THEN upper(btrim(coalesce(s.last_name,''))) = upper(coalesce(v_val,''))
        WHEN 'date_of_birth' THEN s.date_of_birth::text IS NOT DISTINCT FROM v_val
        WHEN 'current_belt' THEN nullif(btrim(coalesce(s.current_belt,'')),'') IS NOT DISTINCT FROM v_val
        WHEN 'branch_id' THEN s.branch_id::text IS NOT DISTINCT FROM v_val
        WHEN 'phone' THEN nullif(btrim(coalesce(s.phone,'')),'') IS NOT DISTINCT FROM v_val OR v_val = ANY(s.alt_phones)
        WHEN 'email' THEN lower(nullif(btrim(coalesce(s.email,'')),'')) IS NOT DISTINCT FROM lower(v_val) OR lower(v_val) = ANY(SELECT lower(e) FROM unnest(s.alt_emails) e)
      END
    ) INTO v_ok;
    IF NOT v_ok AND v_key = 'current_belt' AND v_val IS NOT NULL THEN
      SELECT EXISTS (SELECT 1 FROM student_grading_history h WHERE h.student_id = ANY(v_all) AND h.belt_to = v_val) INTO v_ok;
    END IF;
    IF NOT v_ok THEN
      RAISE EXCEPTION 'The chosen % is not on any of the selected records', replace(v_key, '_', ' ');
    END IF;
    IF v_key = 'first_name' AND v_val IS NULL THEN RAISE EXCEPTION 'A first name is required'; END IF;
  END LOOP;

  v_snap := v_snap || jsonb_build_object('preview', public._merge_preview(p_keep_id, p_drop_ids));

  INSERT INTO student_merge_requests (keep_id, drop_ids, snapshot, requested_by)
  VALUES (p_keep_id, p_drop_ids, v_snap, coalesce(nullif(btrim(p_actor),''),'access'))
  RETURNING id INTO v_id;

  RETURN v_id;
END $$;

-- ===== the one merge routine =====
CREATE OR REPLACE FUNCTION public._merge_students(p_keep uuid, p_drops uuid[], p_overrides jsonb, p_actor text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_counts jsonb := '{}'::jsonb; v_flags jsonb := '[]'::jsonb; v_preview jsonb; v_all uuid[];
  v_n int; v_moved int := 0; v_combined int := 0; v_d uuid; v_ov jsonb := coalesce(p_overrides, '{}'::jsonb);
  v_keep students%ROWTYPE; v_drop students%ROWTYPE; v_final students%ROWTYPE;
  d grading_registrations%ROWTYPE; k grading_registrations%ROWTYPE; r record;
  d_has boolean; k_has boolean; v_use_d boolean; v_label text;
  v_emails text[]; v_phones text[]; v_branches text[]; v_b text; v_rank text[] := ARRAY['basic','silver','gold','platinum'];
  v_status text[] := ARRAY['active','trial','inactive','withdrawn']; v_changes jsonb := '{}'::jsonb;
BEGIN
  IF p_keep IS NULL OR p_drops IS NULL OR array_length(p_drops,1) IS NULL THEN RAISE EXCEPTION 'A record to keep and at least one to remove are required'; END IF;
  IF p_keep = ANY(p_drops) THEN RAISE EXCEPTION 'The kept record cannot also be removed'; END IF;
  v_all := array_prepend(p_keep, p_drops);
  PERFORM 1 FROM students WHERE id = ANY(v_all) ORDER BY id FOR UPDATE;
  SELECT * INTO v_keep FROM students WHERE id = p_keep;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student to keep no longer exists'; END IF;
  IF (SELECT count(*) FROM students WHERE id = ANY(p_drops)) <> array_length(p_drops,1) THEN
    RAISE EXCEPTION 'One or more records to remove no longer exist';
  END IF;

  v_preview := public._merge_preview(p_keep, p_drops);
  v_counts := v_preview->'counts';

  SELECT array_agg(DISTINCT lower(btrim(x.e))) FILTER (WHERE btrim(coalesce(x.e,'')) <> '') INTO v_emails
    FROM (SELECT email AS e FROM students WHERE id = ANY(v_all)
          UNION ALL SELECT unnest(alt_emails) FROM students WHERE id = ANY(v_all)) x;
  SELECT array_agg(DISTINCT btrim(x.p)) FILTER (WHERE btrim(coalesce(x.p,'')) <> '') INTO v_phones
    FROM (SELECT phone AS p FROM students WHERE id = ANY(v_all)
          UNION ALL SELECT unnest(alt_phones) FROM students WHERE id = ANY(v_all)) x;
  SELECT array_agg(DISTINCT s.branch_id::text) FILTER (WHERE s.branch_id IS NOT NULL) INTO v_branches FROM students s WHERE s.id = ANY(v_all);

  FOREACH v_d IN ARRAY p_drops LOOP
    -- one-per-student records: keep the most recently updated
    IF EXISTS (SELECT 1 FROM student_auth WHERE student_id = p_keep) AND EXISTS (SELECT 1 FROM student_auth WHERE student_id = v_d) THEN
      IF (SELECT coalesce(updated_at, created_at, 'epoch') FROM student_auth WHERE student_id = v_d)
         > (SELECT coalesce(updated_at, created_at, 'epoch') FROM student_auth WHERE student_id = p_keep) THEN
        DELETE FROM student_auth WHERE student_id = p_keep;
      ELSE
        DELETE FROM student_auth WHERE student_id = v_d;
      END IF;
    END IF;
    IF EXISTS (SELECT 1 FROM student_medical_notes WHERE student_id = p_keep) AND EXISTS (SELECT 1 FROM student_medical_notes WHERE student_id = v_d) THEN
      IF (SELECT updated_at FROM student_medical_notes WHERE student_id = v_d)
         > (SELECT updated_at FROM student_medical_notes WHERE student_id = p_keep) THEN
        DELETE FROM student_medical_notes WHERE student_id = p_keep;
      ELSE
        DELETE FROM student_medical_notes WHERE student_id = v_d;
      END IF;
    END IF;
    DELETE FROM student_notification_subscriptions x
      WHERE x.student_id = v_d
        AND EXISTS (SELECT 1 FROM student_notification_subscriptions y WHERE y.student_id = p_keep AND y.endpoint = x.endpoint);

    -- gradings: move, or combine when the kept record is already registered for the same slot or term
    FOR d IN SELECT * FROM grading_registrations WHERE student_id = v_d ORDER BY created_at LOOP
      SELECT * INTO k FROM grading_registrations g
        WHERE g.student_id = p_keep AND (g.grading_slot_id = d.grading_slot_id OR g.term_id = d.term_id)
        ORDER BY (g.grading_slot_id IS NOT DISTINCT FROM d.grading_slot_id) DESC, g.created_at LIMIT 1;
      IF NOT FOUND THEN
        UPDATE grading_registrations SET student_id = p_keep WHERE id = d.id;
        v_moved := v_moved + 1;
        CONTINUE;
      END IF;
      v_combined := v_combined + 1;
      d_has := nullif(btrim(coalesce(d.result,'')),'') IS NOT NULL;
      k_has := nullif(btrim(coalesce(k.result,'')),'') IS NOT NULL;
      v_use_d := d_has AND NOT k_has;
      SELECT coalesce(tc.name, 'Grading '||to_char(gs.grading_date,'DD/MM/YYYY'), 'Grading') INTO v_label
        FROM (SELECT 1) one LEFT JOIN term_calendars tc ON tc.id = coalesce(d.term_id, k.term_id)
        LEFT JOIN grading_slots gs ON gs.id = coalesce(d.grading_slot_id, k.grading_slot_id);
      IF d_has AND k_has THEN
        DELETE FROM student_grading_history h WHERE h.grading_registration_id = d.id
          AND EXISTS (SELECT 1 FROM student_grading_history x WHERE x.grading_registration_id = k.id
                       AND x.belt_from IS NOT DISTINCT FROM h.belt_from AND x.belt_to = h.belt_to);
        UPDATE student_grading_history SET student_id = p_keep, grading_registration_id = NULL,
               notes = concat_ws(' · ', nullif(btrim(coalesce(notes,'')),''), 'From merged record')
         WHERE grading_registration_id = d.id;
        v_flags := v_flags || to_jsonb(v_label||': both records had a grading result; both are kept in the grading history.');
      END IF;
      IF d.invoice_item_id IS NOT NULL AND k.invoice_item_id IS NOT NULL AND d.invoice_item_id <> k.invoice_item_id THEN
        v_flags := v_flags || to_jsonb(v_label||': the grading fee was charged on both records. Convert the second payment to credit.');
      END IF;
      UPDATE grading_deletion_requests SET registration_id = k.id, student_id = p_keep WHERE registration_id = d.id;
      UPDATE grading_override_log SET registration_id = k.id, student_id = p_keep WHERE registration_id = d.id;
      DELETE FROM grading_registrations WHERE id = d.id;
      UPDATE grading_registrations g SET
        result = CASE WHEN v_use_d THEN d.result ELSE g.result END,
        scorecard = CASE WHEN v_use_d OR g.scorecard = '{}'::jsonb THEN d.scorecard ELSE g.scorecard END,
        result_manual_override = CASE WHEN v_use_d THEN d.result_manual_override ELSE g.result_manual_override END,
        remark = CASE WHEN v_use_d THEN coalesce(d.remark, g.remark) ELSE coalesce(g.remark, d.remark) END,
        current_belt = CASE WHEN v_use_d THEN d.current_belt ELSE g.current_belt END,
        target_belt = CASE WHEN v_use_d THEN d.target_belt ELSE g.target_belt END,
        grading_slot_id = CASE WHEN v_use_d THEN coalesce(d.grading_slot_id, g.grading_slot_id) ELSE coalesce(g.grading_slot_id, d.grading_slot_id) END,
        original_grading_slot_id = CASE WHEN v_use_d THEN coalesce(d.original_grading_slot_id, g.original_grading_slot_id) ELSE coalesce(g.original_grading_slot_id, d.original_grading_slot_id) END,
        term_id = coalesce(g.term_id, d.term_id),
        invoice_item_id = CASE WHEN v_use_d THEN coalesce(d.invoice_item_id, g.invoice_item_id) ELSE coalesce(g.invoice_item_id, d.invoice_item_id) END,
        certificate_issued = coalesce(g.certificate_issued,false) OR coalesce(d.certificate_issued,false),
        certificate_ii_issued = coalesce(g.certificate_ii_issued,false) OR coalesce(d.certificate_ii_issued,false),
        ready_for_grading = coalesce(g.ready_for_grading,false) OR coalesce(d.ready_for_grading,false),
        fee_override = g.fee_override OR d.fee_override,
        display_name = coalesce(g.display_name, d.display_name),
        notes = nullif(concat_ws(E'\n', nullif(btrim(coalesce(g.notes,'')),''), nullif(btrim(coalesce(d.notes,'')),'')), '')
      WHERE g.id = k.id;
    END LOOP;

    -- lessons on the same date and class: an attended/absent mark beats a booking
    DELETE FROM lesson_bookings kk USING lesson_bookings dd
      WHERE kk.student_id = p_keep AND dd.student_id = v_d AND kk.lesson_date = dd.lesson_date
        AND kk.timetable_id IS NOT DISTINCT FROM dd.timetable_id
        AND dd.status IN ('attended','absent') AND kk.status NOT IN ('attended','absent');
    DELETE FROM lesson_bookings dd USING lesson_bookings kk
      WHERE dd.student_id = v_d AND kk.student_id = p_keep AND kk.lesson_date = dd.lesson_date
        AND kk.timetable_id IS NOT DISTINCT FROM dd.timetable_id AND kk.status <> 'rejected';
    UPDATE lesson_bookings SET student_id = p_keep WHERE student_id = v_d;

    -- progress cards: one per term, the most recently updated
    DELETE FROM student_progress_cards kk USING student_progress_cards dd
      WHERE kk.student_id = p_keep AND dd.student_id = v_d AND kk.term_calendar_id = dd.term_calendar_id AND dd.updated_at > kk.updated_at;
    DELETE FROM student_progress_cards dd USING student_progress_cards kk
      WHERE dd.student_id = v_d AND kk.student_id = p_keep AND kk.term_calendar_id = dd.term_calendar_id;
    UPDATE student_progress_cards SET student_id = p_keep WHERE student_id = v_d;

    DELETE FROM bank_payer_aliases dd USING bank_payer_aliases kk
      WHERE dd.student_id = v_d AND kk.student_id = p_keep AND kk.payer_name = dd.payer_name;
    UPDATE bank_payer_aliases SET student_id = p_keep WHERE student_id = v_d;

    INSERT INTO student_branches (student_id, branch_id, added_by)
      SELECT p_keep, sb.branch_id, sb.added_by FROM student_branches sb WHERE sb.student_id = v_d
      ON CONFLICT (student_id, branch_id) DO NOTHING;
    DELETE FROM student_branches WHERE student_id = v_d;

    -- memberships: one per year; paid first, then the higher tier
    FOR r IN
      SELECT dm.id AS did, km.id AS kid, dm.membership_year AS yr, dm.tier AS dtier, km.tier AS ktier,
             dm.private_lessons_used + km.private_lessons_used AS used,
             (dm.invoice_id IS NULL OR EXISTS (SELECT 1 FROM invoices i WHERE i.id = dm.invoice_id AND lower(coalesce(i.status::text,'')) IN ('paid','verified'))) AS dpaid,
             (km.invoice_id IS NULL OR EXISTS (SELECT 1 FROM invoices i WHERE i.id = km.invoice_id AND lower(coalesce(i.status::text,'')) IN ('paid','verified'))) AS kpaid
      FROM student_memberships dm JOIN student_memberships km ON km.student_id = p_keep AND km.membership_year = dm.membership_year
      WHERE dm.student_id = v_d
    LOOP
      IF (r.dpaid, coalesce(array_position(v_rank, lower(r.dtier)),0)) > (r.kpaid, coalesce(array_position(v_rank, lower(r.ktier)),0)) THEN
        DELETE FROM student_memberships WHERE id = r.kid;
        UPDATE student_memberships SET private_lessons_used = least(private_lessons_total, r.used) WHERE id = r.did;
        v_flags := v_flags || to_jsonb('Membership '||r.yr||': both records had one. Kept '||initcap(r.dtier)||'; review the other membership invoice.');
      ELSE
        DELETE FROM student_memberships WHERE id = r.did;
        UPDATE student_memberships SET private_lessons_used = least(private_lessons_total, r.used) WHERE id = r.kid;
        v_flags := v_flags || to_jsonb('Membership '||r.yr||': both records had one. Kept '||initcap(r.ktier)||'; review the other membership invoice.');
      END IF;
    END LOOP;
    UPDATE student_memberships SET student_id = p_keep WHERE student_id = v_d;

    -- staff matching choices
    DELETE FROM submission_match_overrides o WHERE o.blocked_student_id = v_d
      AND (o.preferred_student_id IN (p_keep, v_d)
           OR EXISTS (SELECT 1 FROM submission_match_overrides x WHERE x.identity_key = o.identity_key AND x.blocked_student_id = p_keep));
    UPDATE submission_match_overrides SET blocked_student_id = p_keep WHERE blocked_student_id = v_d;
    DELETE FROM submission_match_overrides o WHERE o.preferred_student_id = v_d AND o.blocked_student_id = p_keep;
    UPDATE submission_match_overrides SET preferred_student_id = p_keep WHERE preferred_student_id = v_d;
  END LOOP;

  -- everything else simply moves
  UPDATE invoices SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE entitlements SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_grading_history SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE grading_deletion_requests SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE grading_override_log SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE invoice_discount_override_log SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_credits SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_certificates SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_emergency_contacts SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_medical_notes SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_notification_subscriptions SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_update_requests SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_withdrawal_requests SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_branch_chats SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_change_logs SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE student_auth SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE sms_threads SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE sms_outbound SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE submission_match_events SET student_id = p_keep WHERE student_id = ANY(p_drops);
  UPDATE submission_match_events SET previous_student_id = p_keep WHERE previous_student_id = ANY(p_drops);
  UPDATE competition_payment_submissions SET matched_student_id = p_keep WHERE matched_student_id = ANY(p_drops);
  UPDATE grading_payment_submissions SET matched_student_id = p_keep WHERE matched_student_id = ANY(p_drops);
  UPDATE seminar_payment_submissions SET matched_student_id = p_keep WHERE matched_student_id = ANY(p_drops);
  UPDATE guards_purchases SET matched_student_id = p_keep WHERE matched_student_id = ANY(p_drops);
  UPDATE public_chat_callback_requests SET matched_student_id = p_keep WHERE matched_student_id = ANY(p_drops);
  UPDATE public_chat_callback_requests SET created_student_id = p_keep WHERE created_student_id = ANY(p_drops);
  UPDATE public_chat_payment_submissions SET matched_student_id = p_keep WHERE matched_student_id = ANY(p_drops);
  UPDATE public_chat_sessions SET matched_student_id = p_keep WHERE matched_student_id = ANY(p_drops);
  UPDATE documents SET linked_id = p_keep::text
    WHERE linked_type = 'student' AND linked_id = ANY(SELECT unnest(p_drops)::text);
  UPDATE perth_event_registrations pr SET student_id = CASE WHEN pr.student_id = v_keep.student_number OR pr.student_id !~ '^[0-9a-fA-F-]{36}$' THEN v_keep.student_number ELSE p_keep::text END
    WHERE pr.student_id IN (SELECT s.id::text FROM students s WHERE s.id = ANY(p_drops)
                            UNION SELECT s.student_number FROM students s WHERE s.id = ANY(p_drops));
  GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('perth_entries', v_n);

  -- fill blanks on the kept record from the removed ones
  FOR v_drop IN SELECT * FROM students WHERE id = ANY(p_drops) ORDER BY updated_at DESC LOOP
    UPDATE students SET
      last_name                       = coalesce(nullif(trim(coalesce(last_name,'')),''), v_drop.last_name),
      email                           = coalesce(nullif(trim(coalesce(email,'')),''), v_drop.email),
      phone                           = coalesce(nullif(trim(coalesce(phone,'')),''), v_drop.phone),
      whatsapp                        = coalesce(whatsapp, v_drop.whatsapp),
      date_of_birth                   = coalesce(date_of_birth, v_drop.date_of_birth),
      gender                          = coalesce(gender, v_drop.gender),
      address                         = coalesce(nullif(trim(coalesce(address,'')),''), v_drop.address),
      postal_code                     = coalesce(nullif(trim(coalesce(postal_code,'')),''), v_drop.postal_code),
      emergency_contact_name          = coalesce(emergency_contact_name, v_drop.emergency_contact_name),
      emergency_contact_phone         = coalesce(emergency_contact_phone, v_drop.emergency_contact_phone),
      emergency_contact_relationship  = coalesce(emergency_contact_relationship, v_drop.emergency_contact_relationship),
      emergency_contact_2_name        = coalesce(emergency_contact_2_name, v_drop.emergency_contact_2_name),
      emergency_contact_2_phone       = coalesce(emergency_contact_2_phone, v_drop.emergency_contact_2_phone),
      emergency_contact_2_relationship= coalesce(emergency_contact_2_relationship, v_drop.emergency_contact_2_relationship),
      current_belt                    = coalesce(current_belt, v_drop.current_belt),
      branch_id                       = coalesce(branch_id, v_drop.branch_id),
      enrollment_date                 = least(enrollment_date, v_drop.enrollment_date),
      registered_date                 = least(registered_date, v_drop.registered_date),
      nric_passport                   = coalesce(nric_passport, v_drop.nric_passport),
      passport_no                     = coalesce(passport_no, v_drop.passport_no),
      passport_photo_url              = coalesce(passport_photo_url, v_drop.passport_photo_url),
      poom_dan_certificate_url        = coalesce(poom_dan_certificate_url, v_drop.poom_dan_certificate_url),
      pre_conversion_poom             = coalesce(pre_conversion_poom, v_drop.pre_conversion_poom),
      last_dan_conversion_at          = greatest(last_dan_conversion_at, v_drop.last_dan_conversion_at),
      is_employee                     = is_employee OR v_drop.is_employee,
      status                          = CASE WHEN coalesce(array_position(v_status, v_drop.status::text), 99) < coalesce(array_position(v_status, status::text), 99) THEN v_drop.status ELSE status END,
      preferred_name                  = coalesce(preferred_name, v_drop.preferred_name),
      display_name                    = coalesce(display_name, v_drop.display_name),
      certificate_name                = coalesce(certificate_name, v_drop.certificate_name),
      previous_experience             = coalesce(previous_experience, v_drop.previous_experience),
      training_goals                  = coalesce(training_goals, v_drop.training_goals),
      medical_conditions              = coalesce(medical_conditions, v_drop.medical_conditions),
      dietary_restrictions            = coalesce(dietary_restrictions, v_drop.dietary_restrictions),
      referral_source                 = coalesce(referral_source, v_drop.referral_source),
      trial_date                      = coalesce(trial_date, v_drop.trial_date),
      trial_time                      = coalesce(trial_time, v_drop.trial_time),
      nationality                     = coalesce(nationality, v_drop.nationality),
      languages_spoken                = coalesce(languages_spoken, v_drop.languages_spoken),
      allowed_class_types             = coalesce(allowed_class_types, v_drop.allowed_class_types),
      notes                           = nullif(trim(concat_ws(E'\n---\n', nullif(trim(coalesce(notes,'')),''), nullif(trim(coalesce(v_drop.notes,'')),''))), ''),
      updated_at                      = now()
    WHERE id = p_keep;

    INSERT INTO student_change_logs (student_id, action, changes, changed_by, created_at)
    VALUES (p_keep, 'merge',
            jsonb_build_object('merged_from', v_drop.id, 'merged_student_number', v_drop.student_number,
                               'merged_name', v_drop.first_name||' '||coalesce(v_drop.last_name,''),
                               'merged_date_of_birth', v_drop.date_of_birth, 'merged_branch', v_drop.branch_id),
            coalesce(nullif(btrim(coalesce(p_actor,'')),''),'system'), now());
  END LOOP;

  -- staff-chosen values
  UPDATE students SET
    first_name    = CASE WHEN nullif(btrim(coalesce(v_ov->>'first_name','')),'') IS NOT NULL THEN btrim(v_ov->>'first_name') ELSE first_name END,
    last_name     = CASE WHEN v_ov ? 'last_name' THEN nullif(btrim(coalesce(v_ov->>'last_name','')),'') ELSE last_name END,
    date_of_birth = CASE WHEN nullif(btrim(coalesce(v_ov->>'date_of_birth','')),'') IS NOT NULL THEN (v_ov->>'date_of_birth')::date ELSE date_of_birth END,
    branch_id     = CASE WHEN nullif(btrim(coalesce(v_ov->>'branch_id','')),'') IS NOT NULL THEN btrim(v_ov->>'branch_id') ELSE branch_id END,
    phone         = CASE WHEN v_ov ? 'phone' THEN nullif(btrim(coalesce(v_ov->>'phone','')),'') ELSE phone END,
    email         = CASE WHEN v_ov ? 'email' THEN nullif(btrim(coalesce(v_ov->>'email','')),'') ELSE email END
  WHERE id = p_keep;
  IF v_ov ? 'current_belt' THEN
    UPDATE students SET current_belt = nullif(btrim(coalesce(v_ov->>'current_belt','')),'') WHERE id = p_keep
      AND current_belt IS DISTINCT FROM nullif(btrim(coalesce(v_ov->>'current_belt','')),'');
  END IF;
  UPDATE students SET first_name = upper(first_name), last_name = upper(last_name) WHERE id = p_keep;
  SELECT * INTO v_final FROM students WHERE id = p_keep;

  UPDATE students SET
    alt_emails = coalesce((SELECT array_agg(e) FROM unnest(coalesce(v_emails, '{}'::text[])) e WHERE e <> lower(btrim(coalesce(v_final.email,'')))), '{}'::text[]),
    alt_phones = coalesce((SELECT array_agg(p) FROM unnest(coalesce(v_phones, '{}'::text[])) p WHERE p <> btrim(coalesce(v_final.phone,''))), '{}'::text[])
  WHERE id = p_keep;

  -- other home branches become extra branches while lessons remain there
  DELETE FROM student_branches WHERE student_id = p_keep AND branch_id = v_final.branch_id::text;
  FOREACH v_b IN ARRAY coalesce(v_branches, '{}'::text[]) LOOP
    IF v_b IS DISTINCT FROM v_final.branch_id::text AND EXISTS (
      SELECT 1 FROM entitlements e WHERE e.student_id = p_keep AND coalesce(e.is_active,false)
        AND coalesce(e.valid_to, current_date) >= current_date AND coalesce(e.sessions_remaining,0) > 0
        AND (e.branch_scope = v_b OR v_b = ANY(coalesce(e.branch_scopes, '{}'::text[])))) THEN
      INSERT INTO student_branches (student_id, branch_id, added_by) VALUES (p_keep, v_b, 'merge')
        ON CONFLICT (student_id, branch_id) DO NOTHING;
    END IF;
  END LOOP;

  SELECT jsonb_object_agg(f.key, jsonb_build_object('from', f.old, 'to', f.new)) INTO v_changes
  FROM (VALUES
    ('first_name', v_keep.first_name, v_final.first_name), ('last_name', v_keep.last_name, v_final.last_name),
    ('date_of_birth', v_keep.date_of_birth::text, v_final.date_of_birth::text), ('current_belt', v_keep.current_belt, v_final.current_belt),
    ('branch_id', v_keep.branch_id::text, v_final.branch_id::text), ('phone', v_keep.phone, v_final.phone),
    ('email', v_keep.email, v_final.email), ('status', v_keep.status::text, v_final.status::text)) AS f(key, old, new)
  WHERE f.old IS DISTINCT FROM f.new;
  IF v_changes IS NOT NULL THEN
    INSERT INTO student_change_logs (student_id, action, changes, changed_by, created_at)
    VALUES (p_keep, 'merge', jsonb_build_object('fields_changed_by_merge', v_changes),
            coalesce(nullif(btrim(coalesce(p_actor,'')),''),'system'), now());
  END IF;

  -- nothing may still point at a removed record
  FOR r IN
    SELECT c.conrelid::regclass::text AS tbl, a.attname::text AS col
      FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
     WHERE c.contype = 'f' AND c.confrelid = 'public.students'::regclass AND c.conrelid <> 'public.students'::regclass
    UNION
    SELECT v.tbl, v.col FROM (VALUES
      ('student_memberships','student_id'), ('grading_deletion_requests','student_id'), ('grading_override_log','student_id'),
      ('invoice_discount_override_log','student_id'), ('public_chat_callback_requests','matched_student_id'),
      ('public_chat_callback_requests','created_student_id'), ('submission_match_events','student_id'),
      ('submission_match_events','previous_student_id'), ('submission_match_overrides','blocked_student_id'),
      ('submission_match_overrides','preferred_student_id')) AS v(tbl, col)
  LOOP
    EXECUTE format('SELECT count(*) FROM %s WHERE %I = ANY($1)', r.tbl, r.col) INTO v_n USING p_drops;
    IF v_n > 0 THEN
      RAISE EXCEPTION 'Merge stopped, nothing was changed: % record(s) in % still belong to a removed student', v_n, r.tbl;
    END IF;
  END LOOP;

  DELETE FROM students WHERE id = ANY(p_drops);
  GET DIAGNOSTICS v_n = ROW_COUNT;

  RETURN v_counts || jsonb_build_object('gradings_combined', v_combined, 'deleted_students', v_n, 'flags', v_flags);
END $$;

CREATE OR REPLACE FUNCTION public.approve_student_merge_request(p_request_id uuid, p_actor text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_req student_merge_requests%ROWTYPE; v_counts jsonb;
BEGIN
  IF NOT public.is_superadmin(p_actor) THEN
    RAISE EXCEPTION 'Only superadmins can approve student merges';
  END IF;
  SELECT * INTO v_req FROM student_merge_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Merge request not found'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'This request has already been reviewed'; END IF;

  v_counts := public._merge_students(v_req.keep_id, v_req.drop_ids, coalesce(v_req.snapshot->'overrides', '{}'::jsonb), p_actor);

  UPDATE student_merge_requests
     SET status = 'approved', reviewed_by = p_actor, reviewed_at = now(), merge_result = v_counts, updated_at = now()
   WHERE id = p_request_id;
  RETURN v_counts;
END $$;

CREATE OR REPLACE FUNCTION public.merge_students(p_keep_id uuid, p_drop_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'superadmin') THEN
    RAISE EXCEPTION 'Only superadmins can merge students';
  END IF;
  RETURN public._merge_students(p_keep_id, p_drop_ids, '{}'::jsonb, coalesce(auth.jwt()->>'email', 'superadmin'));
END $$;

CREATE OR REPLACE FUNCTION public.access_ops_approvals(p_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'transfers', coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'product',p.name,'size_variant',t.size_variant,'quantity',t.quantity,
        'from_branch',fb.name,'to_branch',tb.name,'reason',t.reason,'requested_by',t.requested_by,'created_at',t.created_at) ORDER BY t.created_at DESC)
      FROM inventory_transfer_requests t LEFT JOIN products p ON p.id=t.product_id
      LEFT JOIN branches fb ON fb.id::text=t.from_branch_id LEFT JOIN branches tb ON tb.id::text=t.to_branch_id WHERE t.status='pending'),'[]'::jsonb),
    'merges', coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'keep_id',m.keep_id,
        'keep_name',(SELECT trim(first_name||' '||coalesce(last_name,'')) FROM students WHERE id=m.keep_id),
        'drop_names',(SELECT string_agg(trim(first_name||' '||coalesce(last_name,'')),', ') FROM students WHERE id=ANY(m.drop_ids)),
        'drop_count',coalesce(array_length(m.drop_ids,1),0),'requested_by',m.requested_by,'created_at',m.created_at,
        'snapshot',m.snapshot) ORDER BY m.created_at DESC)
      FROM student_merge_requests m WHERE m.status='pending'),'[]'::jsonb));
END $function$;

REVOKE ALL ON FUNCTION public._merge_students(uuid, uuid[], jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._merge_preview(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._merge_student_rows(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._merge_students(uuid, uuid[], jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public._merge_preview(uuid, uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public._merge_student_rows(uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.access_student_merge_search(text, text, date) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.access_student_merge_preview(text, uuid, uuid[]) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.public_find_duplicate_students(jsonb) TO anon, authenticated, service_role;