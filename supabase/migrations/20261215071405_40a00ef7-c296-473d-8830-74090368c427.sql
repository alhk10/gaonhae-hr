ALTER TABLE public.grading_registrations
  ADD COLUMN IF NOT EXISTS awaiting_next_slot boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS original_term_id uuid;
ALTER TABLE public.grading_payment_submissions
  ADD COLUMN IF NOT EXISTS awaiting_next_slot boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS grading_registrations_awaiting_idx ON public.grading_registrations (id) WHERE awaiting_next_slot;
CREATE INDEX IF NOT EXISTS grading_payment_submissions_awaiting_idx ON public.grading_payment_submissions (id) WHERE awaiting_next_slot;

-- Earliest later regular, visible, active slot for this belt, age and branch.
CREATE OR REPLACE FUNCTION public._next_grading_slot(p_slot uuid, p_belt text, p_dob date, p_branch text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT gs.id
  FROM grading_slots gs JOIN grading_slots cur ON cur.id = p_slot
  WHERE coalesce(gs.is_hidden,false) = false AND coalesce(gs.slot_kind,'regular') = 'regular' AND coalesce(gs.status,'active') = 'active'
    AND gs.grading_date > cur.grading_date
    AND gs.grading_date >= (now() AT TIME ZONE 'Asia/Singapore')::date
    AND EXISTS (SELECT 1 FROM unnest(gs.belt_levels) b WHERE lower(btrim(b)) = lower(btrim(coalesce(p_belt,''))))
    AND (gs.branch_id::text = p_branch OR p_branch = ANY(coalesce(gs.available_branch_ids::text[], '{}')))
    AND (gs.min_age IS NULL OR p_dob IS NULL OR extract(year FROM age(gs.grading_date, p_dob)) >= gs.min_age)
    AND (gs.max_age IS NULL OR p_dob IS NULL OR extract(year FROM age(gs.grading_date, p_dob)) <= gs.max_age)
  ORDER BY gs.grading_date, gs.start_time NULLS LAST, gs.created_at
  LIMIT 1
$$;

-- Term a slot belongs to, the way access_grading_term_status resolves it.
CREATE OR REPLACE FUNCTION public._grading_slot_term(p_slot uuid, p_branch text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(
    (SELECT t.id FROM term_calendars t WHERE gs.grading_year IS NOT NULL AND gs.grading_term IS NOT NULL
        AND t.year = gs.grading_year AND t.term_number = gs.grading_term
      ORDER BY (t.branch_id::text = p_branch) DESC NULLS LAST LIMIT 1),
    (SELECT t.id FROM term_calendars t WHERE gs.grading_date BETWEEN t.start_date AND t.end_date
      ORDER BY (t.branch_id::text = p_branch) DESC NULLS LAST LIMIT 1))
  FROM grading_slots gs WHERE gs.id = p_slot
$$;

-- Returns 'moved', 'waiting' or 'kept'.
CREATE OR REPLACE FUNCTION public._grading_medical_route_reg(p_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.grading_registrations; v_base uuid; v_next uuid; v_branch text; v_dob date; v_term uuid; v_change boolean; v_back uuid;
BEGIN
  SELECT * INTO r FROM grading_registrations WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR r.grading_slot_id IS NULL THEN RETURN 'kept'; END IF;
  v_base := coalesce(r.original_grading_slot_id, r.grading_slot_id);
  SELECT coalesce(r.branch_id::text, s.branch_id::text), s.date_of_birth INTO v_branch, v_dob FROM students s WHERE s.id = r.student_id;
  v_branch := coalesce(v_branch, r.branch_id::text);
  v_back := CASE WHEN r.original_term_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM grading_registrations o
      WHERE o.student_id = r.student_id AND o.term_id = r.original_term_id AND o.id <> r.id) THEN r.original_term_id ELSE r.term_id END;

  IF r.result IS NOT NULL OR EXISTS (
      SELECT 1 FROM grading_registrations o JOIN grading_slots og ON og.id = o.grading_slot_id JOIN grading_slots b ON b.id = v_base
      WHERE o.student_id = r.student_id AND o.id <> r.id AND og.grading_date > b.grading_date) THEN
    UPDATE grading_registrations SET grading_slot_id = v_base, original_grading_slot_id = NULL, awaiting_next_slot = false,
      term_id = v_back, original_term_id = NULL WHERE id = r.id;
    RETURN 'kept';
  END IF;

  v_next := _next_grading_slot(v_base, r.current_belt, v_dob, v_branch);
  IF v_next IS NULL THEN
    UPDATE grading_registrations SET grading_slot_id = v_base, original_grading_slot_id = NULL, awaiting_next_slot = true,
      term_id = v_back, original_term_id = NULL WHERE id = r.id;
    RETURN 'waiting';
  END IF;

  v_term := _grading_slot_term(v_next, v_branch);
  v_change := r.term_id IS NOT NULL AND v_term IS NOT NULL AND v_term <> r.term_id
    AND NOT EXISTS (SELECT 1 FROM grading_registrations o WHERE o.student_id = r.student_id AND o.term_id = v_term AND o.id <> r.id);
  UPDATE grading_registrations SET grading_slot_id = v_next, original_grading_slot_id = v_base, awaiting_next_slot = false,
    original_term_id = CASE WHEN v_change THEN coalesce(original_term_id, term_id) ELSE original_term_id END,
    term_id = CASE WHEN v_change THEN v_term ELSE term_id END
  WHERE id = r.id;
  RETURN 'moved';
END $$;

CREATE OR REPLACE FUNCTION public._grading_medical_route_sub(p_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.grading_payment_submissions; v_base uuid; v_next uuid; v_branch text; v_dob date;
BEGIN
  SELECT * INTO r FROM grading_payment_submissions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR r.resolved_grading_slot_id IS NULL THEN RETURN 'kept'; END IF;
  v_base := coalesce(r.original_resolved_slot_id, r.resolved_grading_slot_id);
  v_branch := r.branch_id::text; v_dob := r.date_of_birth;
  IF r.matched_student_id IS NOT NULL THEN
    SELECT coalesce(v_branch, s.branch_id::text), coalesce(v_dob, s.date_of_birth) INTO v_branch, v_dob FROM students s WHERE s.id = r.matched_student_id;
  END IF;
  IF r.result IS NOT NULL OR (r.matched_student_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM grading_registrations o JOIN grading_slots og ON og.id = o.grading_slot_id JOIN grading_slots b ON b.id = v_base
      WHERE o.student_id = r.matched_student_id AND og.grading_date > b.grading_date)) THEN
    UPDATE grading_payment_submissions SET resolved_grading_slot_id = v_base, original_resolved_slot_id = NULL, awaiting_next_slot = false WHERE id = r.id;
    RETURN 'kept';
  END IF;
  v_next := _next_grading_slot(v_base, r.current_belt, v_dob, v_branch);
  IF v_next IS NULL THEN
    UPDATE grading_payment_submissions SET resolved_grading_slot_id = v_base, original_resolved_slot_id = NULL, awaiting_next_slot = true WHERE id = r.id;
    RETURN 'waiting';
  END IF;
  UPDATE grading_payment_submissions SET resolved_grading_slot_id = v_next, original_resolved_slot_id = v_base, awaiting_next_slot = false WHERE id = r.id;
  RETURN 'moved';
END $$;

CREATE OR REPLACE FUNCTION public.admin_update_grading_remark(p_registration_id uuid, p_remark text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r public.grading_registrations; v_new text := NULLIF(btrim(p_remark), ''); v_dp uuid; v_src uuid; v_back uuid;
  v_l text := lower(COALESCE(NULLIF(btrim(p_remark), ''),'')); v_was_mc boolean;
BEGIN
  SELECT * INTO r FROM public.grading_registrations WHERE id = p_registration_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  v_was_mc := lower(coalesce(r.remark,'')) = 'medical certificate';
  v_back := CASE WHEN r.original_term_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM grading_registrations o
      WHERE o.student_id = r.student_id AND o.term_id = r.original_term_id AND o.id <> r.id) THEN r.original_term_id ELSE r.term_id END;
  IF v_l = 'medical certificate' AND r.grading_slot_id IS NOT NULL THEN
    IF v_was_mc AND (r.original_grading_slot_id IS NOT NULL OR r.awaiting_next_slot) THEN RETURN; END IF;
    UPDATE public.grading_registrations SET remark = v_new WHERE id = r.id;
    PERFORM public._grading_medical_route_reg(r.id);
  ELSIF v_l IN ('double testing','video testing') AND r.grading_slot_id IS NOT NULL THEN
    -- A Medical Certificate move is undone first, so the hidden slot is the one for the original day.
    v_src := CASE WHEN v_was_mc AND r.original_grading_slot_id IS NOT NULL THEN r.original_grading_slot_id ELSE r.grading_slot_id END;
    v_dp := CASE WHEN v_l = 'double testing' THEN public._double_promotion_slot(v_src) ELSE public._video_grading_slot(v_src) END;
    UPDATE public.grading_registrations SET remark = v_new,
      original_grading_slot_id = CASE WHEN v_src <> r.grading_slot_id THEN (CASE WHEN v_src <> v_dp THEN v_src END)
        ELSE COALESCE(original_grading_slot_id, CASE WHEN grading_slot_id <> v_dp THEN grading_slot_id END) END,
      grading_slot_id = v_dp, awaiting_next_slot = false,
      term_id = CASE WHEN v_was_mc THEN v_back ELSE term_id END,
      original_term_id = CASE WHEN v_was_mc THEN NULL ELSE original_term_id END
    WHERE id = r.id;
  ELSIF r.original_grading_slot_id IS NOT NULL THEN
    UPDATE public.grading_registrations SET remark = v_new, grading_slot_id = original_grading_slot_id,
      original_grading_slot_id = NULL, awaiting_next_slot = false, term_id = v_back, original_term_id = NULL WHERE id = r.id;
  ELSE
    UPDATE public.grading_registrations SET remark = v_new, awaiting_next_slot = false WHERE id = r.id;
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_update_grading_submission_remark(p_submission_id uuid, p_remark text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r public.grading_payment_submissions; v_new text := NULLIF(btrim(p_remark), ''); v_dp uuid; v_src uuid;
  v_l text := lower(COALESCE(NULLIF(btrim(p_remark), ''),'')); v_was_mc boolean;
BEGIN
  SELECT * INTO r FROM public.grading_payment_submissions WHERE id = p_submission_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  v_was_mc := lower(coalesce(r.remark,'')) = 'medical certificate';
  IF v_l = 'medical certificate' AND r.resolved_grading_slot_id IS NOT NULL THEN
    IF v_was_mc AND (r.original_resolved_slot_id IS NOT NULL OR r.awaiting_next_slot) THEN RETURN; END IF;
    UPDATE public.grading_payment_submissions SET remark = v_new WHERE id = r.id;
    PERFORM public._grading_medical_route_sub(r.id);
  ELSIF v_l IN ('double testing','video testing') AND r.resolved_grading_slot_id IS NOT NULL THEN
    v_src := CASE WHEN v_was_mc AND r.original_resolved_slot_id IS NOT NULL THEN r.original_resolved_slot_id ELSE r.resolved_grading_slot_id END;
    v_dp := CASE WHEN v_l = 'double testing' THEN public._double_promotion_slot(v_src) ELSE public._video_grading_slot(v_src) END;
    UPDATE public.grading_payment_submissions SET remark = v_new,
      original_resolved_slot_id = CASE WHEN v_src <> r.resolved_grading_slot_id THEN (CASE WHEN v_src <> v_dp THEN v_src END)
        ELSE COALESCE(original_resolved_slot_id, CASE WHEN resolved_grading_slot_id <> v_dp THEN resolved_grading_slot_id END) END,
      resolved_grading_slot_id = v_dp, awaiting_next_slot = false WHERE id = r.id;
  ELSIF r.original_resolved_slot_id IS NOT NULL THEN
    UPDATE public.grading_payment_submissions SET remark = v_new, resolved_grading_slot_id = original_resolved_slot_id,
      original_resolved_slot_id = NULL, awaiting_next_slot = false WHERE id = r.id;
  ELSE
    UPDATE public.grading_payment_submissions SET remark = v_new, awaiting_next_slot = false WHERE id = r.id;
  END IF;
END $function$;

-- A manual move by staff ends any automatic waiting.
CREATE OR REPLACE FUNCTION public.admin_update_grading_registration_slot(p_registration_id uuid, p_slot_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $function$
  UPDATE public.grading_registrations r
  SET grading_slot_id = p_slot_id, awaiting_next_slot = false,
      original_grading_slot_id = CASE
        WHEN r.original_grading_slot_id IS NOT NULL
         AND (SELECT o.grading_date FROM public.grading_slots o WHERE o.id = r.original_grading_slot_id)
             IS DISTINCT FROM (SELECT n.grading_date FROM public.grading_slots n WHERE n.id = p_slot_id)
        THEN NULL ELSE r.original_grading_slot_id END
  WHERE r.id = p_registration_id;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_grading_submission_slot(p_id uuid, p_slot_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $function$
  UPDATE public.grading_payment_submissions s
  SET resolved_grading_slot_id = p_slot_id, awaiting_next_slot = false,
      original_resolved_slot_id = CASE
        WHEN s.original_resolved_slot_id IS NOT NULL
         AND (SELECT o.grading_date FROM public.grading_slots o WHERE o.id = s.original_resolved_slot_id)
             IS DISTINCT FROM (SELECT n.grading_date FROM public.grading_slots n WHERE n.id = p_slot_id)
        THEN NULL ELSE s.original_resolved_slot_id END,
      updated_at = now()
  WHERE s.id = p_id;
$function$;

-- When a slot is created or opened, waiting Medical Certificate entries that now fit are moved into it.
CREATE OR REPLACE FUNCTION public._grading_route_waiting()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE x record;
BEGIN
  IF coalesce(NEW.is_hidden,false) OR coalesce(NEW.slot_kind,'regular') <> 'regular' OR coalesce(NEW.status,'active') <> 'active' THEN RETURN NEW; END IF;
  FOR x IN SELECT id FROM grading_registrations WHERE awaiting_next_slot AND result IS NULL AND lower(coalesce(remark,'')) = 'medical certificate' LOOP
    BEGIN PERFORM _grading_medical_route_reg(x.id); EXCEPTION WHEN others THEN NULL; END;
  END LOOP;
  FOR x IN SELECT id FROM grading_payment_submissions WHERE awaiting_next_slot AND result IS NULL AND lower(coalesce(remark,'')) = 'medical certificate' LOOP
    BEGIN PERFORM _grading_medical_route_sub(x.id); EXCEPTION WHEN others THEN NULL; END;
  END LOOP;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS zz_grading_route_waiting ON public.grading_slots;
CREATE TRIGGER zz_grading_route_waiting
  AFTER INSERT OR UPDATE OF grading_date, start_time, belt_levels, min_age, max_age, branch_id, available_branch_ids, is_hidden, status, slot_kind
  ON public.grading_slots FOR EACH ROW EXECUTE FUNCTION public._grading_route_waiting();

-- Which Medical Certificate entries were moved or are waiting (ids and dates only).
CREATE OR REPLACE FUNCTION public.get_grading_medical_moves()
RETURNS TABLE(registration_id uuid, submission_id uuid, awaiting boolean, from_date date, to_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT r.id, NULL::uuid, r.awaiting_next_slot, o.grading_date, CASE WHEN r.original_grading_slot_id IS NOT NULL THEN gs.grading_date END
  FROM grading_registrations r LEFT JOIN grading_slots gs ON gs.id = r.grading_slot_id LEFT JOIN grading_slots o ON o.id = r.original_grading_slot_id
  WHERE lower(coalesce(r.remark,'')) = 'medical certificate' AND (r.awaiting_next_slot OR r.original_grading_slot_id IS NOT NULL)
  UNION ALL
  SELECT NULL::uuid, s.id, s.awaiting_next_slot, o.grading_date, CASE WHEN s.original_resolved_slot_id IS NOT NULL THEN gs.grading_date END
  FROM grading_payment_submissions s LEFT JOIN grading_slots gs ON gs.id = s.resolved_grading_slot_id LEFT JOIN grading_slots o ON o.id = s.original_resolved_slot_id
  WHERE lower(coalesce(s.remark,'')) = 'medical certificate' AND (s.awaiting_next_slot OR s.original_resolved_slot_id IS NOT NULL)
$$;
COMMENT ON FUNCTION public.get_grading_medical_moves() IS 'Intentionally callable by anon: the /access grading list is used by password-only staff who connect as anon, like get_public_grading_list. Returns entry ids and grading dates only.';

REVOKE ALL ON FUNCTION public._next_grading_slot(uuid,text,date,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._grading_slot_term(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._grading_medical_route_reg(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._grading_medical_route_sub(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._grading_route_waiting() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_grading_medical_moves() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_grading_medical_moves() TO anon, authenticated, service_role;