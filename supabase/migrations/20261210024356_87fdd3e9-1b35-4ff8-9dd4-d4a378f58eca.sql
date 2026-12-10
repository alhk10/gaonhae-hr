ALTER TABLE public.competition_events ADD COLUMN IF NOT EXISTS gst_inclusive boolean NOT NULL DEFAULT true;
UPDATE public.competition_events SET gst_inclusive = false;

CREATE OR REPLACE FUNCTION public.admin_set_competition_event_gst(p_id uuid, p_gst_inclusive boolean)
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ UPDATE competition_events SET gst_inclusive=coalesce(p_gst_inclusive,true), updated_at=now() WHERE id=p_id; $$;

DROP FUNCTION IF EXISTS public.get_public_competition_events();
CREATE FUNCTION public.get_public_competition_events()
 RETURNS TABLE(id uuid, name text, is_active boolean, display_order integer, indemnity_clause text, require_indemnity_form boolean, require_passport boolean, require_photo boolean, coaching_label text, coaching_amount numeric, extra_lines jsonb, coaching_required boolean, indemnity_template_url text, indemnity_template_name text, require_grading_card boolean, registration_deadline timestamp with time zone, require_one_option boolean, tshirt_size_enabled boolean, gst_inclusive boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT e.id, e.name,
    (e.is_active AND (e.registration_deadline IS NULL OR e.registration_deadline > now())),
    e.display_order, e.indemnity_clause,
    e.require_indemnity_form, e.require_passport, e.require_photo,
    e.coaching_label, COALESCE(e.coaching_amount, 0), COALESCE(e.extra_lines, '[]'::jsonb),
    COALESCE(e.coaching_required, true),
    e.indemnity_template_url, e.indemnity_template_name,
    COALESCE(e.require_grading_card, false), e.registration_deadline,
    e.require_one_option, e.tshirt_size_enabled, e.gst_inclusive
  FROM public.competition_events e
  ORDER BY e.display_order, e.name;
$function$;
GRANT EXECUTE ON FUNCTION public.get_public_competition_events() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_competition_event_gst(uuid, boolean) TO anon, authenticated;