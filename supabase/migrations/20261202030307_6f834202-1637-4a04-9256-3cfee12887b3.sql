DROP FUNCTION IF EXISTS public.access_grading_overrides(text);
CREATE FUNCTION public.access_grading_overrides(p_password text)
 RETURNS TABLE(id uuid, student_id uuid, student_name text, branch_name text, term_name text, paid_weeks integer, term_weeks integer, password_label text, created_at timestamptz, seen_at timestamptz, removed_at timestamptz, invoice_id uuid, invoice_number text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF public._access_scope_read(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN QUERY SELECT o.id, o.student_id, trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')), b.name, t.name,
    o.paid_weeks, o.term_weeks, o.password_label, o.created_at, o.seen_at, o.removed_at, i.id, i.invoice_number
  FROM grading_override_log o LEFT JOIN students s ON s.id=o.student_id
  LEFT JOIN branches b ON b.id=o.branch_id LEFT JOIN term_calendars t ON t.id=o.term_id
  LEFT JOIN grading_registrations r ON r.id=o.registration_id
  LEFT JOIN invoice_items ii ON ii.id=r.invoice_item_id
  LEFT JOIN invoices i ON i.id=ii.invoice_id
  ORDER BY o.created_at DESC LIMIT 300;
END $function$;
GRANT EXECUTE ON FUNCTION public.access_grading_overrides(text) TO anon, authenticated;