-- 1. All-branch check must also refuse an unknown password (NULL scope).
CREATE OR REPLACE FUNCTION public._access_require_all(p_password text)
 RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  IF public._access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
END $function$;

-- 2. Correction requests may only be decided by a superadmin or through the all-branch password wrapper below.
CREATE OR REPLACE FUNCTION public._approval_actor_ok()
 RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(public.is_superadmin(auth.jwt()->>'email'), false) THEN RETURN; END IF;
  IF current_setting('app.approval_actor', true) = 'access-all' THEN RETURN; END IF;
  RAISE EXCEPTION 'Superadmin or all-branch password required';
END $function$;
REVOKE ALL ON FUNCTION public._approval_actor_ok() FROM PUBLIC, anon, authenticated;

DO $do$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.approve_submission_edit_request(uuid)'::regprocedure);
  IF position('_approval_actor_ok' in d) = 0 THEN
    n := replace(d, E'BEGIN\n  SELECT * INTO v_req FROM public.submission_edit_requests WHERE id = p_id;',
                    E'BEGIN\n  PERFORM public._approval_actor_ok();\n  SELECT * INTO v_req FROM public.submission_edit_requests WHERE id = p_id;');
    IF n = d THEN RAISE EXCEPTION 'approve_submission_edit_request: anchor not found'; END IF;
    EXECUTE n;
  END IF;
END $do$;

CREATE OR REPLACE FUNCTION public.reject_submission_edit_request(p_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public._approval_actor_ok();
  UPDATE public.submission_edit_requests
     SET status = 'rejected', reviewed_at = now(), reviewed_by = 'superadmin',
         review_note = p_note, updated_at = now()
   WHERE id = p_id AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Request not found or already reviewed';
  END IF;
END;
$function$;

-- 3. /access (all-branch password): correction requests with the same live details as the dashboard.
CREATE OR REPLACE FUNCTION public.access_submission_edit_approvals(p_password text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_ids uuid[];
BEGIN
  IF public._access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT coalesce(array_agg(id), '{}') INTO v_ids FROM submission_edit_requests WHERE status = 'pending';
  RETURN jsonb_build_object(
    'requests', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC) FROM submission_edit_requests r WHERE r.status = 'pending'), '[]'::jsonb),
    'contexts', coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM public.get_submission_edit_request_context(v_ids) c), '[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.access_submission_edit_decide(p_password text, p_id uuid, p_approve boolean, p_note text DEFAULT NULL::text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF public._access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  PERFORM set_config('app.approval_actor', 'access-all', true);
  IF p_approve THEN PERFORM public.approve_submission_edit_request(p_id);
  ELSE PERFORM public.reject_submission_edit_request(p_id, p_note); END IF;
  PERFORM set_config('app.approval_actor', '', true);
  UPDATE submission_edit_requests SET reviewed_by = 'access:all-branch' WHERE id = p_id;
END $function$;

-- 4. /access (all-branch password): /hello payments whose lesson times failed to save (last 30 days).
CREATE OR REPLACE FUNCTION public.access_failed_schedule_alerts(p_password text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF public._access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', e.id, 'created_at', e.created_at, 'error', e.payload->>'error',
      'invoice_id', i.id, 'invoice_number', i.invoice_number, 'student_id', i.student_id,
      'student_name', nullif(trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')), '')) ORDER BY e.created_at DESC)
    FROM public_chat_events e
    LEFT JOIN invoices i ON i.id::text = e.payload->>'invoice_id'
    LEFT JOIN students s ON s.id = i.student_id
    WHERE e.step = 'planned_schedule_failed' AND e.created_at > now() - interval '30 days'), '[]'::jsonb);
END $function$;

GRANT EXECUTE ON FUNCTION public.access_submission_edit_approvals(text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.access_submission_edit_decide(text, uuid, boolean, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.access_failed_schedule_alerts(text) TO anon, authenticated, service_role;

-- 5. A /hello request already waiting in an action list is not repeated under Notifications.
CREATE OR REPLACE FUNCTION public._callback_listed_for_action(c public.public_chat_callback_requests, p_dashboard boolean)
 RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $function$
  SELECT
    -- "Messages from /hello" (same rule as access_list_chat_messages)
    (c.resolved_at IS NULL AND c.rejected_at IS NULL AND coalesce(c.message,'') <> ''
       AND coalesce(c.type = 'general_callback' OR (c.type = 'no_match_request' AND c.message ILIKE 'Help find my account%'), false))
    -- dashboard "Public Hello Chat — Unmatched" (same rule as listUnmatchedChatCallbacks)
    OR (p_dashboard AND c.matched_student_id IS NULL
        AND coalesce(c.status <> 'rejected', false) AND coalesce(c.type <> 'lesson_schedule_request', false));
$function$;
REVOKE ALL ON FUNCTION public._callback_listed_for_action(public.public_chat_callback_requests, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notifications_list(p_password text DEFAULT NULL::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
        -- p_password is NULL only on the superadmin dashboard, which also lists unmatched requests
        AND NOT public._callback_listed_for_action(c, p_password IS NULL)
      LIMIT 300) t), '[]'::jsonb));
END $function$;