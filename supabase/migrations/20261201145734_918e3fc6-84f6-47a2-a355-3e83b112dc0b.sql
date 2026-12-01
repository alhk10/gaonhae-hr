CREATE TABLE public.lesson_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id text NOT NULL,
  term_id uuid NOT NULL REFERENCES public.term_calendars(id) ON DELETE CASCADE,
  week_number integer NOT NULL CHECK (week_number >= 1),
  title text NOT NULL,
  notes text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lesson_plans_lookup_idx ON public.lesson_plans (branch_id, term_id, week_number);
CREATE INDEX lesson_plans_term_idx ON public.lesson_plans (term_id);

CREATE TABLE public.lesson_plan_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.lesson_plans(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  duration_minutes integer NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  title text NOT NULL DEFAULT '',
  image_url text,
  link_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lesson_plan_activities_plan_idx ON public.lesson_plan_activities (plan_id, sort_order);

GRANT ALL ON public.lesson_plans, public.lesson_plan_activities TO service_role;
ALTER TABLE public.lesson_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_plan_activities ENABLE ROW LEVEL SECURITY;
-- No direct client policies: access only through password-gated functions below.

CREATE TRIGGER lesson_plans_updated_at BEFORE UPDATE ON public.lesson_plans
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER lesson_plan_activities_updated_at BEFORE UPDATE ON public.lesson_plan_activities
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.access_lesson_plans(p_password text, p_branch_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_scope text;
BEGIN
  v_scope := public._access_scope_read(p_password);
  IF v_scope IS NULL OR NOT public._scope_has(v_scope, p_branch_id) THEN RAISE EXCEPTION 'Access denied'; END IF;
  RETURN jsonb_build_object(
    'terms', coalesce((SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'start_date', t.start_date, 'end_date', t.end_date) ORDER BY t.start_date)
       FROM term_calendars t WHERE t.branch_id = p_branch_id AND t.is_active IS NOT FALSE), '[]'::jsonb),
    'plans', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'term_id', p.term_id, 'week_number', p.week_number, 'title', p.title, 'notes', p.notes, 'sort_order', p.sort_order,
        'activities', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'duration_minutes', a.duration_minutes, 'title', a.title,
             'image_url', a.image_url, 'link_url', a.link_url) ORDER BY a.sort_order, a.created_at)
           FROM lesson_plan_activities a WHERE a.plan_id = p.id), '[]'::jsonb)
      ) ORDER BY p.week_number, p.sort_order, p.created_at)
      FROM lesson_plans p WHERE p.branch_id = p_branch_id), '[]'::jsonb)
  );
END $$;

CREATE OR REPLACE FUNCTION public.access_lesson_plan_save(p_password text, p_plan jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_scope text; v_id uuid; v_branch text; v_term uuid; v_week int; v_title text; a jsonb; i int := 0; v_link text;
BEGIN
  v_scope := public._access_scope(p_password);
  v_id := nullif(p_plan->>'id','')::uuid;
  v_branch := p_plan->>'branch_id';
  v_term := (p_plan->>'term_id')::uuid;
  v_week := (p_plan->>'week_number')::int;
  v_title := btrim(coalesce(p_plan->>'title',''));
  IF v_title = '' THEN RAISE EXCEPTION 'Plan title is required'; END IF;
  IF v_week IS NULL OR v_week < 1 THEN RAISE EXCEPTION 'Invalid week'; END IF;
  IF v_scope IS NULL OR NOT public._scope_has(v_scope, v_branch) THEN RAISE EXCEPTION 'Access denied'; END IF;
  IF NOT EXISTS (SELECT 1 FROM term_calendars WHERE id = v_term AND branch_id = v_branch) THEN RAISE EXCEPTION 'Term not found for this branch'; END IF;
  IF v_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM lesson_plans WHERE id = v_id AND public._scope_has(v_scope, branch_id)) THEN RAISE EXCEPTION 'Plan not found'; END IF;
    UPDATE lesson_plans SET title = v_title, notes = nullif(btrim(coalesce(p_plan->>'notes','')),''), term_id = v_term, week_number = v_week, branch_id = v_branch
      WHERE id = v_id;
    DELETE FROM lesson_plan_activities WHERE plan_id = v_id;
  ELSE
    INSERT INTO lesson_plans (branch_id, term_id, week_number, title, notes, sort_order)
    VALUES (v_branch, v_term, v_week, v_title, nullif(btrim(coalesce(p_plan->>'notes','')),''),
      coalesce((SELECT max(sort_order)+1 FROM lesson_plans WHERE branch_id = v_branch AND term_id = v_term AND week_number = v_week), 0))
    RETURNING id INTO v_id;
  END IF;
  FOR a IN SELECT * FROM jsonb_array_elements(coalesce(p_plan->'activities','[]'::jsonb)) LOOP
    v_link := nullif(btrim(coalesce(a->>'link_url','')),'');
    IF v_link IS NOT NULL AND v_link !~* '^https?://' THEN RAISE EXCEPTION 'Links must start with http:// or https://'; END IF;
    INSERT INTO lesson_plan_activities (plan_id, sort_order, duration_minutes, title, image_url, link_url)
    VALUES (v_id, i, greatest(coalesce((a->>'duration_minutes')::int, 0), 0), btrim(coalesce(a->>'title','')),
      nullif(a->>'image_url',''), v_link);
    i := i + 1;
  END LOOP;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_lesson_plan_delete(p_password text, p_plan_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_scope text;
BEGIN
  v_scope := public._access_scope(p_password);
  DELETE FROM lesson_plans WHERE id = p_plan_id AND v_scope IS NOT NULL AND public._scope_has(v_scope, branch_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Plan not found'; END IF;
END $$;

REVOKE ALL ON FUNCTION public.access_lesson_plans(text, text), public.access_lesson_plan_save(text, jsonb), public.access_lesson_plan_delete(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_lesson_plans(text, text), public.access_lesson_plan_save(text, jsonb), public.access_lesson_plan_delete(text, uuid) TO anon, authenticated;

CREATE POLICY "Read lesson plan images" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'payment-proofs' AND (storage.foldername(name))[1] = 'lesson-plans');