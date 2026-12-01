CREATE OR REPLACE FUNCTION public.access_lesson_plans(p_password text, p_branch_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_scope text;
BEGIN
  v_scope := public._access_scope_read(p_password);
  IF v_scope IS NULL OR NOT public._scope_has(v_scope, p_branch_id) THEN RAISE EXCEPTION 'Access denied'; END IF;
  RETURN jsonb_build_object(
    'terms', coalesce((SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'start_date', t.start_date, 'end_date', t.end_date,
        'total_weeks', t.total_weeks,
        'breaks', coalesce((SELECT jsonb_agg(jsonb_build_object('start_date', b.start_date, 'end_date', b.end_date)) FROM term_breaks b WHERE b.term_id = t.id), '[]'::jsonb)
      ) ORDER BY t.start_date)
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