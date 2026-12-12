
CREATE OR REPLACE FUNCTION public._grading_line_duplicate_of(p_item_id uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH me AS (
    SELECT ii.id, ii.invoice_id, i.student_id, i.issue_date::date AS issue_date,
      lower(regexp_replace(btrim(coalesce(ii.description,'')), '\s+', ' ', 'g')) AS d
    FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE ii.id = p_item_id
  ), c AS (
    SELECT x.id, x.invoice_id, i2.invoice_number, x.created_at,
      EXISTS (SELECT 1 FROM grading_registrations r WHERE r.invoice_item_id = x.id) AS has_reg,
      lower(coalesce(i2.status,'')) AS st
    FROM me JOIN invoices i2 ON i2.student_id = me.student_id
    JOIN invoice_items x ON x.invoice_id = i2.id
    WHERE me.student_id IS NOT NULL AND me.d LIKE '%>>%'
      AND lower(coalesce(i2.status,'')) NOT IN ('cancelled','void')
      AND coalesce(x.metadata->>'refunded','false') <> 'true'
      AND lower(regexp_replace(btrim(coalesce(x.description,'')), '\s+', ' ', 'g')) = me.d
      AND abs(i2.issue_date::date - me.issue_date) <= 45
  ), top AS (
    SELECT * FROM c WHERE c.id = p_item_id OR c.has_reg OR c.st IN ('paid','verified','partially_paid')
    ORDER BY has_reg DESC, created_at, id LIMIT 1
  )
  SELECT CASE WHEN top.invoice_id <> (SELECT invoice_id FROM me) THEN top.invoice_number END FROM top;
$function$;
REVOKE ALL ON FUNCTION public._grading_line_duplicate_of(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._grading_line_duplicate_of(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public._grading_resolve_slot(p_item_id uuid)
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE it record; v_slot uuid; v_from text; v_age int; v_n int; v_date date;
BEGIN
  SELECT ii.id, ii.description, ii.metadata, i.student_id, i.issue_date::date AS issue_date,
         s.branch_id::text AS branch_id, s.date_of_birth
    INTO it FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
    LEFT JOIN students s ON s.id = i.student_id WHERE ii.id = p_item_id;
  IF it.id IS NULL THEN RETURN NULL; END IF;
  v_slot := nullif(it.metadata->>'grading_slot_id','')::uuid;
  IF v_slot IS NOT NULL AND EXISTS (SELECT 1 FROM grading_slots WHERE id = v_slot) THEN RETURN v_slot; END IF;
  v_slot := NULL;
  IF it.student_id IS NULL THEN RETURN NULL; END IF;
  SELECT r.grading_slot_id INTO v_slot
    FROM grading_registrations r JOIN grading_slots gs ON gs.id = r.grading_slot_id
    LEFT JOIN invoice_items x ON x.id = r.invoice_item_id LEFT JOIN invoices xi ON xi.id = x.invoice_id
   WHERE r.student_id = it.student_id AND r.result IS NULL
     AND gs.grading_date >= it.issue_date AND gs.grading_date <= it.issue_date + 120
     AND lower(coalesce(xi.status,'')) NOT IN ('cancelled','void')
   ORDER BY gs.grading_date LIMIT 1;
  IF v_slot IS NOT NULL THEN RETURN v_slot; END IF;
  IF position('>>' in coalesce(it.description,'')) = 0 THEN RETURN NULL; END IF;
  v_from := lower(btrim(split_part(it.description,'>>',1)));
  v_age := CASE WHEN it.date_of_birth IS NOT NULL THEN extract(year FROM age(current_date, it.date_of_birth))::int END;
  SELECT min(gs.grading_date) INTO v_date FROM grading_slots gs
   WHERE coalesce(gs.is_hidden,false) = false AND coalesce(gs.slot_kind,'regular') = 'regular'
     AND gs.grading_date >= it.issue_date AND gs.grading_date <= it.issue_date + 120
     AND EXISTS (SELECT 1 FROM unnest(gs.belt_levels) b WHERE lower(btrim(b)) = v_from)
     AND (gs.branch_id::text = it.branch_id OR it.branch_id = ANY(coalesce(gs.available_branch_ids, '{}')))
     AND (gs.min_age IS NULL OR v_age IS NULL OR v_age >= gs.min_age)
     AND (gs.max_age IS NULL OR v_age IS NULL OR v_age <= gs.max_age);
  IF v_date IS NULL THEN RETURN NULL; END IF;
  SELECT count(*), (array_agg(gs.id))[1] INTO v_n, v_slot FROM grading_slots gs
   WHERE coalesce(gs.is_hidden,false) = false AND coalesce(gs.slot_kind,'regular') = 'regular'
     AND gs.grading_date = v_date
     AND EXISTS (SELECT 1 FROM unnest(gs.belt_levels) b WHERE lower(btrim(b)) = v_from)
     AND (gs.branch_id::text = it.branch_id OR it.branch_id = ANY(coalesce(gs.available_branch_ids, '{}')))
     AND (gs.min_age IS NULL OR v_age IS NULL OR v_age >= gs.min_age)
     AND (gs.max_age IS NULL OR v_age IS NULL OR v_age <= gs.max_age);
  IF v_n = 1 THEN RETURN v_slot; END IF;
  RETURN NULL;
END $function$;
REVOKE ALL ON FUNCTION public._grading_resolve_slot(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._grading_resolve_slot(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public._hello_link_grading_item(p_item_id uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE it record; v_student uuid; v_branch text; v_belt text; v_slot record; v_slot_id uuid; v_term uuid;
  v_from text; v_to text; v_reg record; v_is_grading boolean;
BEGIN
  SELECT ii.id, ii.product_id, ii.description, ii.metadata, i.student_id AS inv_student, i.status AS inv_status
    INTO it FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE ii.id = p_item_id;
  IF it.id IS NULL OR it.inv_student IS NULL THEN RETURN 'skip'; END IF;
  v_is_grading := EXISTS (SELECT 1 FROM products p WHERE p.id = it.product_id AND p.category_id = '31514844-78dc-43f2-bf07-41d124d175e2');
  IF nullif(it.metadata->>'grading_slot_id','') IS NULL AND NOT v_is_grading THEN RETURN 'skip'; END IF;
  IF lower(coalesce(it.inv_status,'')) IN ('cancelled','void') OR coalesce(it.metadata->>'refunded','false') = 'true' THEN RETURN 'skip'; END IF;
  IF EXISTS (SELECT 1 FROM grading_registrations WHERE invoice_item_id = p_item_id) THEN RETURN 'already'; END IF;
  IF public._grading_line_duplicate_of(p_item_id) IS NOT NULL THEN RETURN 'duplicate'; END IF;
  v_student := it.inv_student;
  v_slot_id := public._grading_resolve_slot(p_item_id);
  IF v_slot_id IS NULL THEN RETURN 'noslot'; END IF;
  SELECT * INTO v_slot FROM grading_slots WHERE id = v_slot_id;
  IF v_slot.id IS NULL THEN RETURN 'noslot'; END IF;
  SELECT branch_id::text, current_belt INTO v_branch, v_belt FROM students WHERE id = v_student;
  SELECT id INTO v_term FROM term_calendars WHERE branch_id::text = v_branch AND v_slot.grading_date BETWEEN start_date AND end_date ORDER BY start_date DESC LIMIT 1;
  IF position('>>' in coalesce(it.description,'')) > 0 THEN
    v_from := btrim(split_part(it.description,'>>',1)); v_to := btrim(split_part(it.description,'>>',2));
  END IF;
  SELECT * INTO v_reg FROM grading_registrations r WHERE r.student_id = v_student AND r.invoice_item_id IS NULL
    AND (r.grading_slot_id = v_slot.id OR (v_term IS NOT NULL AND r.term_id = v_term))
    AND r.result IS NULL
    AND (v_from IS NULL OR v_from NOT ILIKE 'Foundation %' OR r.current_belt IS NULL OR r.current_belt = v_from OR r.grading_slot_id IS NULL)
    ORDER BY (r.grading_slot_id = v_slot.id) DESC NULLS LAST, r.created_at DESC LIMIT 1;
  IF v_reg.id IS NOT NULL THEN
    UPDATE grading_registrations SET grading_slot_id = v_slot.id, invoice_item_id = p_item_id,
      current_belt = coalesce(v_from, current_belt), target_belt = coalesce(v_to, target_belt),
      term_id = coalesce(term_id, v_term), branch_id = coalesce(branch_id, v_branch)
    WHERE id = v_reg.id;
    RETURN 'linked';
  END IF;
  -- One entry per student per slot/term: a further line is an extra step of that entry (see _grading_steps).
  IF EXISTS (SELECT 1 FROM grading_registrations r WHERE r.student_id = v_student
       AND (r.grading_slot_id = v_slot.id OR (v_term IS NOT NULL AND r.term_id = v_term))) THEN
    RETURN 'step';
  END IF;
  BEGIN
    INSERT INTO grading_registrations(student_id, grading_slot_id, invoice_item_id, current_belt, target_belt, term_id, branch_id, created_by)
    VALUES (v_student, v_slot.id, p_item_id, coalesce(v_from, v_belt), coalesce(v_to, v_belt), v_term, v_branch,
            CASE WHEN it.metadata->>'source' = 'public_hello_chat' THEN 'public_hello_chat' ELSE 'invoice_link' END);
  EXCEPTION WHEN unique_violation THEN RETURN 'conflict'; END;
  RETURN 'created';
END $function$;

CREATE OR REPLACE FUNCTION public.trg_hello_link_grading_item()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.product_id IS NOT NULL OR nullif(NEW.metadata->>'grading_slot_id','') IS NOT NULL THEN
    BEGIN PERFORM public._hello_link_grading_item(NEW.id);
    EXCEPTION WHEN OTHERS THEN RAISE WARNING 'grading link failed for %: %', NEW.id, SQLERRM; END;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public._grading_steps(p_reg_id uuid)
 RETURNS TABLE(step integer, belt_from text, belt_to text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE r grading_registrations%ROWTYPE; v_inv uuid; v_issue date; v_desc text; v_m text[]; v_f text; v_t text; v_next text; i int := 1;
BEGIN
  SELECT * INTO r FROM grading_registrations WHERE id = p_reg_id;
  v_f := r.current_belt; v_t := r.target_belt;
  IF r.invoice_item_id IS NOT NULL THEN
    SELECT ii.description, ii.invoice_id, inv.issue_date::date INTO v_desc, v_inv, v_issue
      FROM invoice_items ii JOIN invoices inv ON inv.id = ii.invoice_id WHERE ii.id = r.invoice_item_id;
    v_m := regexp_match(coalesce(v_desc,''), '^\s*(.+?)\s*>>\s*(.+?)\s*$');
    IF v_m IS NOT NULL THEN v_f := initcap(v_m[1]); v_t := initcap(v_m[2]); END IF;
  END IF;
  step := i; belt_from := v_f; belt_to := v_t; RETURN NEXT;
  IF v_m IS NOT NULL AND v_f ILIKE 'Foundation%' THEN
    LOOP
      EXIT WHEN i >= 5 OR v_t NOT ILIKE 'Foundation%';
      SELECT initcap(m[2]) INTO v_next
        FROM invoice_items ii2 JOIN invoices i2 ON i2.id = ii2.invoice_id,
        LATERAL regexp_match(ii2.description, '^\s*(.+?)\s*>>\s*(.+?)\s*$') m
        WHERE ii2.id <> r.invoice_item_id AND lower(trim(m[1])) = lower(v_t)
          AND (ii2.invoice_id = v_inv OR (
                i2.student_id = r.student_id
            AND lower(coalesce(i2.status,'')) IN ('paid','verified')
            AND coalesce(ii2.metadata->>'refunded','false') <> 'true'
            AND NOT EXISTS (SELECT 1 FROM grading_registrations g WHERE g.invoice_item_id = ii2.id)
            AND abs(i2.issue_date::date - v_issue) <= 45
            AND coalesce(nullif(ii2.metadata->>'grading_slot_id','')::uuid, r.grading_slot_id) IS NOT DISTINCT FROM r.grading_slot_id))
        ORDER BY (ii2.invoice_id = v_inv) DESC, ii2.created_at LIMIT 1;
      EXIT WHEN v_next IS NULL;
      i := i + 1; step := i; belt_from := v_t; belt_to := v_next; RETURN NEXT;
      v_t := v_next; v_next := NULL;
    END LOOP;
  END IF;
END $function$;

DROP FUNCTION IF EXISTS public.get_public_grading_list(text, date, date);
CREATE FUNCTION public.get_public_grading_list(p_branch_id text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS TABLE(source text, submission_id uuid, registration_id uuid, slot_id uuid, branch_id text, branch_name text, branch_country text, grading_date date, start_time time without time zone, end_time time without time zone, location text, slot_title text, student_name text, current_belt text, target_belt text, paid_status text, amount numeric, proof_url text, result text, remark text, student_id uuid, certificate_name text, first_name text, last_name text, student_current_belt text, invoice_id uuid, invoice_status text, invoice_number text, scorecard jsonb, duplicate_of text, payment_pending boolean, balance_due numeric)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT 'registration'::text, NULL::uuid, gr.id, gs.id,
    COALESCE(gr.branch_id, s.branch_id, gs.branch_id), COALESCE(bg.name, bs.name, b.name), COALESCE(bg.country, bs.country, b.country),
    gs.grading_date, gs.start_time, gs.end_time, gs.location, gs.title,
    COALESCE(NULLIF(btrim(gr.display_name), ''), NULLIF(btrim(s.display_name), ''), upper(btrim(coalesce(s.first_name,'') || ' ' || coalesce(s.last_name,''))))::text,
    gr.current_belt, gr.target_belt,
    CASE WHEN i.status IN ('paid','verified') THEN 'paid' ELSE 'pending verification' END,
    CASE WHEN ii.id IS NOT NULL THEN round(coalesce(ii.total_amount, 0) * coalesce(i.total_amount, 0) / nullif((SELECT sum(x.total_amount) FROM public.invoice_items x WHERE x.invoice_id = i.id AND coalesce(x.metadata->>'refunded', 'false') <> 'true'), 0), 2) ELSE gps_src.amount END, gps_src.proof_url, gr.result, gr.remark, s.id,
    COALESCE(NULLIF(btrim(s.certificate_name), ''), NULLIF(btrim(coalesce(s.first_name,'') || ' ' || coalesce(s.last_name,'')), ''))::text,
    s.first_name, s.last_name, s.current_belt, ii.invoice_id, i.status, i.invoice_number, gr.scorecard::jsonb,
    NULL::text,
    (i.id IS NOT NULL AND EXISTS (SELECT 1 FROM public.payments py WHERE py.invoice_id = i.id AND lower(coalesce(py.verification_status,'')) = 'pending')),
    i.balance_due
  FROM public.grading_registrations gr
  LEFT JOIN public.grading_slots gs ON gs.id = gr.grading_slot_id
  LEFT JOIN public.branches b ON b.id = gs.branch_id
  JOIN public.students s ON s.id = gr.student_id
  LEFT JOIN public.branches bs ON bs.id = s.branch_id
  LEFT JOIN public.branches bg ON bg.id = gr.branch_id
  LEFT JOIN public.invoice_items ii ON ii.id = gr.invoice_item_id
  LEFT JOIN public.invoices i ON i.id = ii.invoice_id
  LEFT JOIN LATERAL (SELECT amount, proof_url FROM public.grading_payment_submissions WHERE matched_invoice_id = ii.invoice_id ORDER BY created_at DESC LIMIT 1) gps_src ON TRUE
  WHERE coalesce(i.status, '') <> 'cancelled' AND coalesce(ii.metadata->>'refunded', 'false') <> 'true'
    AND (gs.id IS NOT NULL OR ii.id IS NOT NULL)
    AND ((gs.id IS NULL AND i.issue_date::date >= COALESCE(p_from, CURRENT_DATE - 30) - 30 AND (p_to IS NULL OR i.issue_date::date <= p_to))
      OR (gs.grading_date >= COALESCE(p_from, CURRENT_DATE - INTERVAL '30 days') AND (p_to IS NULL OR gs.grading_date <= p_to)))
    AND (p_branch_id IS NULL OR COALESCE(gr.branch_id, s.branch_id, gs.branch_id) = p_branch_id)
  UNION ALL
  SELECT 'submission'::text, gps.id, NULL::uuid, gs.id, gps.branch_id, b.name, b.country,
    gs.grading_date, gs.start_time, gs.end_time, gs.location, gs.title,
    COALESCE(NULLIF(btrim(gps.display_name), ''), upper(btrim(coalesce(gps.first_name,'') || ' ' || coalesce(gps.last_name,''))))::text,
    gps.current_belt, NULL::text,
    CASE WHEN gps.status = 'verified' THEN 'paid' WHEN gps.status = 'rejected' THEN 'rejected' ELSE 'pending verification' END,
    gps.amount, gps.proof_url, gps.result, gps.remark, gps.matched_student_id, NULL::text,
    gps.first_name, gps.last_name, s2.current_belt, gps.matched_invoice_id, NULL::text, NULL::text, NULL::jsonb,
    NULL::text, false, NULL::numeric
  FROM public.grading_payment_submissions gps
  LEFT JOIN public.grading_slots gs ON gs.id = gps.resolved_grading_slot_id
  LEFT JOIN public.branches b ON b.id = gps.branch_id
  LEFT JOIN public.students s2 ON s2.id = gps.matched_student_id
  WHERE gps.status <> 'rejected' AND gps.matched_invoice_id IS NULL
    AND (gs.grading_date IS NULL OR (gs.grading_date >= COALESCE(p_from, CURRENT_DATE - INTERVAL '30 days') AND (p_to IS NULL OR gs.grading_date <= p_to)))
    AND (p_branch_id IS NULL OR gps.branch_id = p_branch_id)
  UNION ALL
  SELECT CASE WHEN i.created_by = 'public_hello_chat' THEN 'hello' ELSE 'invoice' END, NULL::uuid, NULL::uuid, gs.id, i.branch_id, b.name, b.country,
    gs.grading_date, gs.start_time, gs.end_time, gs.location, gs.title,
    COALESCE(NULLIF(btrim(s.display_name), ''), upper(btrim(coalesce(s.first_name,'') || ' ' || coalesce(s.last_name,''))))::text,
    CASE WHEN position('>>' in coalesce(ii.description,'')) > 0 THEN btrim(split_part(ii.description,'>>',1)) ELSE s.current_belt END,
    CASE WHEN position('>>' in coalesce(ii.description,'')) > 0 THEN btrim(split_part(ii.description,'>>',2)) END,
    CASE WHEN i.status IN ('paid','verified') THEN 'paid' WHEN i.status = 'cancelled' THEN 'rejected' ELSE 'pending verification' END,
    round(coalesce(ii.total_amount, 0) * coalesce(i.total_amount, 0) / nullif((SELECT sum(x.total_amount) FROM public.invoice_items x WHERE x.invoice_id = i.id AND coalesce(x.metadata->>'refunded', 'false') <> 'true'), 0), 2), pay.proof_of_payment_url, NULL::text,
    CASE WHEN i.created_by = 'public_hello_chat' THEN 'Registered via /hello' ELSE 'From invoice' END, s.id,
    COALESCE(NULLIF(btrim(s.certificate_name), ''), NULLIF(btrim(coalesce(s.first_name,'') || ' ' || coalesce(s.last_name,'')), ''))::text,
    s.first_name, s.last_name, s.current_belt, i.id, i.status, i.invoice_number, NULL::jsonb,
    public._grading_line_duplicate_of(ii.id),
    EXISTS (SELECT 1 FROM public.payments py WHERE py.invoice_id = i.id AND lower(coalesce(py.verification_status,'')) = 'pending'),
    i.balance_due
  FROM (
    SELECT x.id, x.invoice_id, x.description, x.total_amount, x.metadata
    FROM public.invoice_items x
    JOIN public.products p ON p.id = x.product_id AND p.category_id = '31514844-78dc-43f2-bf07-41d124d175e2'
    WHERE coalesce(x.metadata->>'refunded', 'false') <> 'true'
      AND NOT EXISTS (SELECT 1 FROM public.grading_registrations g WHERE g.invoice_item_id = x.id)
    OFFSET 0
  ) ii
  JOIN public.invoices i ON i.id = ii.invoice_id AND i.status <> 'cancelled'
    AND (p_branch_id IS NULL OR i.branch_id = p_branch_id)
    AND i.issue_date::date >= COALESCE(p_from, CURRENT_DATE - 30) - 150
  LEFT JOIN public.students s ON s.id = i.student_id
  LEFT JOIN public.branches b ON b.id = i.branch_id
  LEFT JOIN LATERAL (SELECT public._grading_resolve_slot(ii.id) AS sid) rs ON true
  LEFT JOIN public.grading_slots gs ON gs.id = rs.sid
  LEFT JOIN LATERAL (SELECT py.proof_of_payment_url FROM public.payments py WHERE py.invoice_id = i.id AND py.payment_method <> 'credit' ORDER BY py.created_at DESC LIMIT 1) pay ON true
  WHERE ((gs.id IS NULL AND i.issue_date::date >= COALESCE(p_from, CURRENT_DATE - 30) - 30 AND (p_to IS NULL OR i.issue_date::date <= p_to))
      OR (gs.grading_date >= COALESCE(p_from, CURRENT_DATE - INTERVAL '30 days') AND (p_to IS NULL OR gs.grading_date <= p_to)))
  ORDER BY 8 NULLS LAST, 9 NULLS LAST, 6 NULLS LAST, 13;
$function$;
GRANT EXECUTE ON FUNCTION public.get_public_grading_list(text, date, date) TO anon, authenticated, service_role;

DO $repair$
DECLARE l record; v_res text;
BEGIN
  FOR l IN
    SELECT ii.id, ii.invoice_id, ii.description
    FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id JOIN products p ON p.id = ii.product_id
    WHERE p.category_id = '31514844-78dc-43f2-bf07-41d124d175e2' AND i.status <> 'cancelled'
      AND coalesce(ii.metadata->>'refunded','false') <> 'true' AND i.issue_date::date >= DATE '2026-11-01'
      AND NOT EXISTS (SELECT 1 FROM grading_registrations r WHERE r.invoice_item_id = ii.id)
    ORDER BY ii.created_at
  LOOP
    BEGIN v_res := public._hello_link_grading_item(l.id);
    EXCEPTION WHEN OTHERS THEN v_res := 'error: ' || SQLERRM; END;
    INSERT INTO invoice_change_logs (invoice_id, action, field_name, new_value, changes, changed_by)
    VALUES (l.invoice_id, 'grading_link_repair', 'grading_entry', v_res,
      jsonb_build_object('item_id', l.id, 'description', l.description, 'reason', 'Grading line was not joined to a grading entry; invoice totals unchanged'), 'system');
  END LOOP;
END $repair$;
