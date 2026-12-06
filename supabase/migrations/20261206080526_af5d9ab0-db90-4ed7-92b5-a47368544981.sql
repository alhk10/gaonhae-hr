CREATE OR REPLACE FUNCTION public.access_staff_on_duty(p_password text, p_date date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_scope text := _access_scope(p_password);
BEGIN
  IF v_scope IS NULL THEN RAISE EXCEPTION 'Invalid password'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', b.id, 'employee_name', coalesce(nullif(e.display_name,''), b.employee_name),
      'branch_id', b.branch_id, 'branch_name', coalesce(br.name, b.branch_name), 'status', b.status,
      'check_in', a.check_in, 'check_out', a.check_out) ORDER BY coalesce(br.name, b.branch_name), coalesce(e.display_name, b.employee_name))
    FROM slot_bookings_new b
    LEFT JOIN employees e ON e.id::text = b.employee_id
    LEFT JOIN branches br ON br.id = b.branch_id
    LEFT JOIN LATERAL (SELECT min(check_in) check_in, max(check_out) check_out FROM attendance x
                       WHERE x.employee_id = b.employee_id AND x.date = b.date) a ON true
    WHERE b.date = p_date AND coalesce(b.status,'') NOT IN ('cancelled','rejected')
      AND (v_scope = '*' OR _scope_has(v_scope, b.branch_id))), '[]'::jsonb);
END $$;
GRANT EXECUTE ON FUNCTION public.access_staff_on_duty(text, date) TO anon, authenticated;