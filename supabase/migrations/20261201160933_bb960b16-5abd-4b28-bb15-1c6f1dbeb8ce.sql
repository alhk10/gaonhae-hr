ALTER TABLE public.lesson_plan_activities ADD COLUMN IF NOT EXISTS description text;
DO $do$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.access_lesson_plans(text,text)'::regprocedure);
  d := replace(d, '''link_url'', a.link_url)', '''link_url'', a.link_url, ''description'', a.description)');
  EXECUTE d;
  d := pg_get_functiondef('public.access_lesson_plan_save(text,jsonb)'::regprocedure);
  d := replace(d, 'title, image_url, link_url)', 'title, image_url, link_url, description)');
  d := replace(d, 'nullif(a->>''image_url'',''''), v_link);', 'nullif(a->>''image_url'',''''), v_link, nullif(btrim(coalesce(a->>''description'','''')),''''));');
  IF position('description' in d) = 0 THEN RAISE EXCEPTION 'patch failed'; END IF;
  EXECUTE d;
END $do$;