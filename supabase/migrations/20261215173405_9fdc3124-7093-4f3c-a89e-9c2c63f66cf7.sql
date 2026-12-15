CREATE OR REPLACE FUNCTION public._auto_payment_tallies(p public.payments)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT
    EXISTS (
      SELECT 1 FROM invoices i
      WHERE i.id = p.invoice_id
        AND round(COALESCE(i.balance_due, 0) * 100) = 0
        AND round((SELECT COALESCE(sum(public._payment_counted_amount(q)), 0) FROM payments q
                   WHERE q.invoice_id = i.id AND COALESCE(q.verification_status, 'pending') <> 'rejected') * 100)
            = round(COALESCE(i.total_amount, 0) * 100)
        AND NOT EXISTS (SELECT 1 FROM payments q
                        WHERE q.invoice_id = i.id AND COALESCE(q.verification_status, 'pending') = 'pending')
    )
    AND (
      (p.proof_scan_amount IS NOT NULL AND round(p.proof_scan_amount * 100) = round(p.amount * 100))
      OR (
        p.payment_method = 'credit' AND p.proof_of_payment_url IS NULL AND p.proof_scan_amount IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM payments q
          WHERE q.invoice_id = p.invoice_id AND q.id <> p.id
            AND COALESCE(q.verification_status, 'pending') <> 'rejected'
            AND q.payment_method IS DISTINCT FROM 'credit'
            AND (q.proof_scan_amount IS NULL OR round(q.proof_scan_amount * 100) <> round(q.amount * 100))
        )
      )
    )
    AND COALESCE(p.proof_scan_status, '') <> 'duplicate'
    AND NOT COALESCE(p.proof_scan_details ? 'duplicate_of', false)
    AND public._payment_duplicate_of(p.id, p.amount, p.proof_scan_details) IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM payments o
      WHERE o.id <> p.id AND COALESCE(o.verification_status, 'pending') <> 'rejected'
        AND NULLIF(p.proof_scan_details->>'reference', '') IS NOT NULL
        AND o.proof_scan_details->>'reference' = p.proof_scan_details->>'reference'
    );
$function$;

REVOKE ALL ON FUNCTION public._auto_payment_tallies(public.payments) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notifications_list(p_password text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public._notif_actor(p_password);
  RETURN jsonb_build_object(
    'auto_payments', coalesce((SELECT jsonb_agg(x ORDER BY x->>'verified_at' DESC) FROM (
      SELECT jsonb_build_object('id', p.id, 'payment_number', p.payment_number, 'amount', p.amount, 'method', p.payment_method,
        'scanned', p.proof_scan_amount, 'verified_by', p.verified_by, 'verified_at', p.verified_at,
        'invoice_id', i.id, 'invoice_number', i.invoice_number, 'invoice_total', i.total_amount,
        'student_id', s.id, 'student_name', trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')),
        'branch_name', b.name, 'country', b.country) x
      FROM payments p
      LEFT JOIN invoices i ON i.id = p.invoice_id
      LEFT JOIN students s ON s.id = i.student_id
      LEFT JOIN branches b ON b.id::text = i.branch_id::text
      WHERE p.is_verified AND p.verified_at > now() - interval '14 days'
        AND (p.verified_by IN ('auto_scan','guards order') OR p.verified_by ILIKE 'ANEXT%')
        AND NOT EXISTS (SELECT 1 FROM notification_seen n WHERE n.kind='auto_payment' AND n.ref_id=p.id::text)
        AND NOT public._auto_payment_tallies(p)
      LIMIT 300) t), '[]'::jsonb),
    'callbacks', coalesce((SELECT jsonb_agg(x ORDER BY x->>'created_at' DESC) FROM (
      SELECT jsonb_build_object('id', c.id, 'name', c.name, 'type', c.type, 'message', c.message, 'phone', c.contact_phone,
        'email', c.contact_email, 'preferred_time', c.preferred_time, 'status', c.status, 'created_at', c.created_at,
        'student_id', coalesce(c.matched_student_id, c.created_student_id), 'branch_name', b.name) x
      FROM public_chat_callback_requests c
      LEFT JOIN branches b ON b.id::text = c.branch_id::text
      WHERE c.created_at > now() - interval '14 days'
        AND NOT EXISTS (SELECT 1 FROM notification_seen n WHERE n.kind='callback' AND n.ref_id=c.id::text)
      LIMIT 300) t), '[]'::jsonb));
END $function$;