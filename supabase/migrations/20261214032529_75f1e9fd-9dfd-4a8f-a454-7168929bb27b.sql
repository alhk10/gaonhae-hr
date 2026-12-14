CREATE OR REPLACE FUNCTION public.get_staff_grading_slots_by_date(p_date date)
 RETURNS TABLE(id uuid, branch_id text, branch_name text, grading_date date, start_time time without time zone, end_time time without time zone, title text, is_hidden boolean, slot_kind text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT gs.id, gs.branch_id, b.name, gs.grading_date, gs.start_time, gs.end_time, gs.title,
         COALESCE(gs.is_hidden, false), COALESCE(gs.slot_kind, 'regular')
  FROM public.grading_slots gs
  JOIN public.branches b ON b.id = gs.branch_id
  WHERE gs.grading_date = p_date
    AND COALESCE(gs.status, 'active') <> 'cancelled'
  ORDER BY COALESCE(gs.is_hidden, false), gs.start_time NULLS LAST, b.name;
$function$;

REVOKE ALL ON FUNCTION public.get_staff_grading_slots_by_date(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_staff_grading_slots_by_date(date) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_staff_grading_slots_by_date(date) IS
  'Staff slot picker for /access grading edits: same as get_public_grading_slots_by_date but includes hidden slots. Returns only slot titles, times and branch names (no student data), so it is intentionally callable by password-only staff sessions.';

CREATE OR REPLACE FUNCTION public.admin_update_grading_registration_slot(p_registration_id uuid, p_slot_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  UPDATE public.grading_registrations r
  SET grading_slot_id = p_slot_id,
      original_grading_slot_id = CASE
        WHEN r.original_grading_slot_id IS NOT NULL
         AND (SELECT o.grading_date FROM public.grading_slots o WHERE o.id = r.original_grading_slot_id)
             IS DISTINCT FROM (SELECT n.grading_date FROM public.grading_slots n WHERE n.id = p_slot_id)
        THEN NULL ELSE r.original_grading_slot_id END
  WHERE r.id = p_registration_id;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_grading_submission_slot(p_id uuid, p_slot_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  UPDATE public.grading_payment_submissions s
  SET resolved_grading_slot_id = p_slot_id,
      original_resolved_slot_id = CASE
        WHEN s.original_resolved_slot_id IS NOT NULL
         AND (SELECT o.grading_date FROM public.grading_slots o WHERE o.id = s.original_resolved_slot_id)
             IS DISTINCT FROM (SELECT n.grading_date FROM public.grading_slots n WHERE n.id = p_slot_id)
        THEN NULL ELSE s.original_resolved_slot_id END,
      updated_at = now()
  WHERE s.id = p_id;
$function$;