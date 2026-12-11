ALTER TABLE public.students ADD COLUMN IF NOT EXISTS poom_dan_stage integer, ADD COLUMN IF NOT EXISTS poom_dan_stage_set_at timestamptz;

CREATE OR REPLACE FUNCTION public._poom_dan_band(p_belt text)
RETURNS int4range LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE lower(btrim(coalesce(p_belt,'')))
    WHEN '1st poom' THEN int4range(1,3,'[]') WHEN '1st dan' THEN int4range(1,3,'[]')
    WHEN '2nd poom' THEN int4range(4,10,'[]') WHEN '2nd dan' THEN int4range(4,10,'[]')
    WHEN '3rd poom' THEN int4range(11,26,'[]') WHEN '3rd dan' THEN int4range(11,26,'[]')
    ELSE NULL END
$$;

CREATE OR REPLACE FUNCTION public._students_poom_dan_stage_validate()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE b int4range;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.current_belt IS DISTINCT FROM OLD.current_belt
     AND NEW.poom_dan_stage IS NOT DISTINCT FROM OLD.poom_dan_stage THEN
    NEW.poom_dan_stage := NULL; NEW.poom_dan_stage_set_at := NULL;
  END IF;
  IF NEW.poom_dan_stage IS NOT NULL THEN
    b := public._poom_dan_band(NEW.current_belt);
    IF b IS NULL OR NOT (b @> NEW.poom_dan_stage) THEN
      RAISE EXCEPTION 'Stage % is not valid for belt %', NEW.poom_dan_stage, coalesce(NEW.current_belt,'(none)');
    END IF;
  END IF;
  IF TG_OP = 'INSERT' OR NEW.poom_dan_stage IS DISTINCT FROM OLD.poom_dan_stage THEN
    NEW.poom_dan_stage_set_at := CASE WHEN NEW.poom_dan_stage IS NULL THEN NULL ELSE now() END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_students_poom_dan_stage ON public.students;
CREATE TRIGGER trg_students_poom_dan_stage BEFORE INSERT OR UPDATE OF current_belt, poom_dan_stage ON public.students
FOR EACH ROW EXECUTE FUNCTION public._students_poom_dan_stage_validate();

CREATE OR REPLACE FUNCTION public.get_student_completed_grading_stages(p_student_id uuid)
RETURNS TABLE(stage_number integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (SELECT poom_dan_stage, poom_dan_stage_set_at, public._poom_dan_band(current_belt) b FROM public.students WHERE id = p_student_id),
  inv AS (
    SELECT (regexp_match(p.name, '^\s*Stage\s+(\d+)(?:\s*-\s*(\d+))?', 'i')) m, i.created_at
    FROM public.invoice_items ii JOIN public.invoices i ON i.id = ii.invoice_id JOIN public.products p ON p.id = ii.product_id
    WHERE i.student_id = p_student_id AND i.status IN ('paid','verified') AND p.name ~* '^\s*Stage\s+\d+'
  ),
  inv_stages AS (
    SELECT generate_series(m[1]::int, greatest(m[1]::int, coalesce(m[2]::int, m[1]::int))) n, created_at FROM inv
  )
  SELECT DISTINCT n FROM (
    SELECT generate_series(lower(s.b), s.poom_dan_stage) n FROM s WHERE s.poom_dan_stage IS NOT NULL AND s.b IS NOT NULL
    UNION ALL
    SELECT x.n FROM inv_stages x, s
    WHERE s.poom_dan_stage IS NULL OR (x.created_at > s.poom_dan_stage_set_at AND x.n > s.poom_dan_stage)
  ) q
$$;

DROP FUNCTION IF EXISTS public.admin_update_student_basic(uuid, text, text, text, text, boolean, text, text, date, text, text, text[], text[], boolean, boolean);
CREATE FUNCTION public.admin_update_student_basic(p_student_id uuid, p_belt text, p_branch_id text, p_status text, p_actor text, p_clear_belt boolean DEFAULT false, p_first_name text DEFAULT NULL::text, p_last_name text DEFAULT NULL::text, p_date_of_birth date DEFAULT NULL::date, p_email text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_alt_emails text[] DEFAULT NULL::text[], p_alt_phones text[] DEFAULT NULL::text[], p_clear_email boolean DEFAULT false, p_clear_phone boolean DEFAULT false, p_poom_dan_stage integer DEFAULT NULL, p_set_poom_dan_stage boolean DEFAULT false)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_old students%ROWTYPE; v_status text; v_new_belt text; v_first text; v_last text;
  v_email text; v_phone text; v_dob date; v_alt_emails text[]; v_alt_phones text[]; v_new_stage int;
BEGIN
  SELECT * INTO v_old FROM students WHERE id = p_student_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student not found'; END IF;
  v_status := CASE WHEN p_status IS NULL OR btrim(p_status) = '' THEN NULL ELSE lower(btrim(p_status)) END;
  IF v_status IS NOT NULL AND v_status NOT IN ('active','inactive','trial','withdrawn') THEN
    RAISE EXCEPTION 'Invalid status: %. Use active, inactive, trial or withdrawn.', p_status;
  END IF;
  v_new_belt := CASE WHEN p_clear_belt THEN NULL WHEN p_belt IS NOT NULL THEN NULLIF(btrim(p_belt),'') ELSE v_old.current_belt END;
  v_first := COALESCE(NULLIF(upper(btrim(coalesce(p_first_name,''))),''), v_old.first_name);
  v_last  := CASE WHEN p_last_name IS NULL THEN v_old.last_name ELSE NULLIF(upper(btrim(p_last_name)),'') END;
  v_dob   := COALESCE(p_date_of_birth, v_old.date_of_birth);
  v_email := CASE WHEN p_clear_email THEN NULL WHEN p_email IS NOT NULL THEN NULLIF(lower(btrim(p_email)),'') ELSE v_old.email END;
  v_phone := CASE WHEN p_clear_phone THEN NULL WHEN p_phone IS NOT NULL THEN NULLIF(btrim(p_phone),'') ELSE v_old.phone END;
  v_alt_emails := CASE WHEN p_alt_emails IS NULL THEN v_old.alt_emails
    ELSE (SELECT COALESCE(array_agg(DISTINCT lower(btrim(e))), '{}'::text[]) FROM unnest(p_alt_emails) e WHERE NULLIF(btrim(e),'') IS NOT NULL) END;
  v_alt_phones := CASE WHEN p_alt_phones IS NULL THEN v_old.alt_phones
    ELSE (SELECT COALESCE(array_agg(DISTINCT btrim(e)), '{}'::text[]) FROM unnest(p_alt_phones) e WHERE NULLIF(btrim(e),'') IS NOT NULL) END;
  v_new_stage := CASE WHEN p_set_poom_dan_stage THEN p_poom_dan_stage
                      WHEN v_new_belt IS DISTINCT FROM v_old.current_belt THEN NULL
                      ELSE v_old.poom_dan_stage END;

  UPDATE students SET
    current_belt = v_new_belt,
    branch_id = COALESCE(NULLIF(btrim(coalesce(p_branch_id,'')),''), branch_id),
    status = COALESCE(v_status, status),
    first_name = v_first, last_name = v_last, date_of_birth = v_dob,
    email = v_email, phone = v_phone, alt_emails = v_alt_emails, alt_phones = v_alt_phones,
    poom_dan_stage = v_new_stage,
    updated_at = now(), updated_by = p_actor
  WHERE id = p_student_id;

  IF v_new_belt IS DISTINCT FROM v_old.current_belt THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'current_belt', v_old.current_belt, v_new_belt, p_actor);
  END IF;
  IF v_new_stage IS DISTINCT FROM v_old.poom_dan_stage THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'poom_dan_stage', v_old.poom_dan_stage::text, v_new_stage::text, p_actor);
  END IF;
  IF p_branch_id IS NOT NULL AND NULLIF(btrim(p_branch_id),'') IS DISTINCT FROM v_old.branch_id THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'branch_id', v_old.branch_id, btrim(p_branch_id), p_actor);
  END IF;
  IF v_status IS NOT NULL AND v_status IS DISTINCT FROM v_old.status THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'status', v_old.status, v_status, p_actor);
  END IF;
  IF v_first IS DISTINCT FROM v_old.first_name THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'first_name', v_old.first_name, v_first, p_actor);
  END IF;
  IF v_last IS DISTINCT FROM v_old.last_name THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'last_name', v_old.last_name, v_last, p_actor);
  END IF;
  IF v_dob IS DISTINCT FROM v_old.date_of_birth THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'date_of_birth', v_old.date_of_birth::text, v_dob::text, p_actor);
  END IF;
  IF v_email IS DISTINCT FROM v_old.email THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'email', v_old.email, v_email, p_actor);
  END IF;
  IF v_phone IS DISTINCT FROM v_old.phone THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'phone', v_old.phone, v_phone, p_actor);
  END IF;
  IF v_alt_emails IS DISTINCT FROM v_old.alt_emails THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'alt_emails', array_to_string(coalesce(v_old.alt_emails,'{}'), ', '), array_to_string(coalesce(v_alt_emails,'{}'), ', '), p_actor);
  END IF;
  IF v_alt_phones IS DISTINCT FROM v_old.alt_phones THEN
    INSERT INTO student_change_logs (student_id, action, field_name, old_value, new_value, changed_by) VALUES (p_student_id, 'update', 'alt_phones', array_to_string(coalesce(v_old.alt_phones,'{}'), ', '), array_to_string(coalesce(v_alt_phones,'{}'), ', '), p_actor);
  END IF;
END;
$function$;
GRANT EXECUTE ON FUNCTION public.admin_update_student_basic(uuid, text, text, text, text, boolean, text, text, date, text, text, text[], text[], boolean, boolean, integer, boolean) TO anon, authenticated, service_role;

UPDATE public.students SET poom_dan_stage = 2
WHERE upper(first_name || ' ' || coalesce(last_name,'')) LIKE '%KAI YUAN%ELIJAH%' AND current_belt ILIKE '1st Poom';