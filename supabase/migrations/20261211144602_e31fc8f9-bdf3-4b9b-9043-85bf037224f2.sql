DROP FUNCTION IF EXISTS public.access_memberships_list(text, uuid[]);
CREATE FUNCTION public.access_memberships_list(p_password text, p_student_ids uuid[])
 RETURNS TABLE(id uuid, student_id uuid, tier text, branch_id text, private_lessons_total integer, private_lessons_used integer, valid_to date, invoice_id uuid, invoice_status text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_scope text;
BEGIN
  IF public.sms_is_superadmin() THEN v_scope := '*'; ELSE v_scope := public._access_scope(p_password); END IF;
  IF v_scope IS NULL OR v_scope = '' THEN RAISE EXCEPTION 'A valid /access password is required'; END IF;
  RETURN QUERY SELECT m.id, m.student_id, m.tier, m.branch_id, m.private_lessons_total, m.private_lessons_used, m.valid_to, m.invoice_id, i.status::text
    FROM student_memberships m LEFT JOIN invoices i ON i.id = m.invoice_id
    WHERE m.student_id = ANY(p_student_ids) AND m.membership_year = 2027
      AND (v_scope = '*' OR public._scope_has(v_scope, m.branch_id) OR EXISTS (SELECT 1 FROM students s WHERE s.id = m.student_id AND public._scope_has(v_scope, s.branch_id)));
END $function$;
GRANT EXECUTE ON FUNCTION public.access_memberships_list(text, uuid[]) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_membership_payments(p_password text)
 RETURNS TABLE(membership_id uuid, student_id uuid, student_name text, branch_id text, branch_name text, tier text,
   private_lessons_total integer, private_lessons_used integer, valid_to date,
   invoice_id uuid, invoice_number text, invoice_status text, invoice_date timestamptz, line_amount numeric, balance_due numeric, currency text,
   payment_id uuid, payment_amount numeric, payment_scan_amount numeric, payment_status text, payment_method text, payment_date timestamptz, proof_url text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_scope text;
BEGIN
  IF public.sms_is_superadmin() THEN v_scope := '*'; ELSE v_scope := public._access_scope(p_password); END IF;
  IF v_scope IS NULL OR v_scope = '' THEN RAISE EXCEPTION 'A valid /access password is required'; END IF;
  RETURN QUERY
  SELECT m.id, s.id, trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')), s.branch_id, b.name, m.tier,
    m.private_lessons_total, m.private_lessons_used, m.valid_to,
    i.id, i.invoice_number, i.status::text, i.created_at, ii.total_amount, i.balance_due, coalesce(b.currency, CASE WHEN lower(coalesce(b.country,'')) LIKE 'au%' THEN 'AUD' ELSE 'SGD' END),
    p.id, p.amount, p.proof_scan_amount, coalesce(p.verification_status, CASE WHEN p.is_verified THEN 'verified' END), p.payment_method::text, p.created_at, p.proof_of_payment_url
  FROM student_memberships m
  JOIN students s ON s.id = m.student_id
  LEFT JOIN branches b ON b.id::text = s.branch_id::text
  LEFT JOIN invoices i ON i.id = m.invoice_id
  LEFT JOIN invoice_items ii ON ii.id = m.invoice_item_id
  LEFT JOIN LATERAL (SELECT * FROM payments pp WHERE pp.invoice_id = i.id ORDER BY pp.created_at DESC LIMIT 1) p ON true
  WHERE m.membership_year = 2027
    AND (v_scope = '*' OR public._scope_has(v_scope, s.branch_id::text))
  UNION ALL
  SELECT NULL::uuid, s.id, trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')), s.branch_id::text, b.name, NULL::text,
    0, 0, NULL::date, NULL::uuid, NULL::text, NULL::text, NULL::timestamptz, NULL::numeric, NULL::numeric, coalesce(b.currency,'SGD'),
    NULL::uuid, NULL::numeric, NULL::numeric, NULL::text, NULL::text, NULL::timestamptz, NULL::text
  FROM students s JOIN branches b ON b.id::text = s.branch_id::text
  WHERE s.status = 'active' AND lower(coalesce(b.country,'')) LIKE 's%'
    AND NOT EXISTS (SELECT 1 FROM student_memberships m WHERE m.student_id = s.id AND m.membership_year = 2027)
    AND (v_scope = '*' OR public._scope_has(v_scope, s.branch_id::text));
END $function$;
REVOKE ALL ON FUNCTION public.access_membership_payments(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_membership_payments(text) TO anon, authenticated;