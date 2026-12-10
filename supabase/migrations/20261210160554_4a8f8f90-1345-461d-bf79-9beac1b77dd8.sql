CREATE TABLE public.notification_seen (
  kind text NOT NULL,
  ref_id text NOT NULL,
  seen_by text,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, ref_id)
);
GRANT ALL ON public.notification_seen TO service_role;
ALTER TABLE public.notification_seen ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public._notif_actor(p_password text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF public.is_superadmin(auth.jwt()->>'email') THEN RETURN auth.jwt()->>'email'; END IF;
  IF p_password IS NOT NULL AND public._access_scope(p_password) = '*' THEN RETURN 'access:Hp97533488'; END IF;
  RAISE EXCEPTION 'Superadmin or all-branch password required';
END $$;
REVOKE ALL ON FUNCTION public._notif_actor(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notifications_list(p_password text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
END $$;

CREATE OR REPLACE FUNCTION public.notifications_mark_seen(p_kind text, p_ref_id text, p_password text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_who text := public._notif_actor(p_password);
BEGIN
  IF p_kind NOT IN ('auto_payment','callback') THEN RAISE EXCEPTION 'Unknown notification kind'; END IF;
  INSERT INTO notification_seen(kind, ref_id, seen_by) VALUES (p_kind, p_ref_id, v_who) ON CONFLICT DO NOTHING;
END $$;

REVOKE ALL ON FUNCTION public.notifications_list(text), public.notifications_mark_seen(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notifications_list(text), public.notifications_mark_seen(text,text,text) TO anon, authenticated;