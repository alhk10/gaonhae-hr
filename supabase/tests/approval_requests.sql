-- Regression check with no saved changes, run as the migration owner.
-- 1. A /hello request is repeated under Notifications only when no action list still shows it.
-- 2. Correction requests are decided only by a superadmin or through the all-branch password.
DO $tests$
DECLARE c public.public_chat_callback_requests;
BEGIN
  c := jsonb_populate_record(NULL::public.public_chat_callback_requests,
    '{"type":"no_match_request","status":"new","message":"Help find my account. No student match."}'::jsonb);
  ASSERT public._callback_listed_for_action(c, false), 'open message is listed under Messages on /access';
  ASSERT public._callback_listed_for_action(c, true), 'open message is listed on the dashboard';

  c.resolved_at := now();
  ASSERT NOT public._callback_listed_for_action(c, false), 'done message leaves the /access action lists';
  ASSERT public._callback_listed_for_action(c, true), 'done but unmatched stays under Unmatched on the dashboard';

  c.matched_student_id := gen_random_uuid(); c.status := 'matched';
  ASSERT NOT public._callback_listed_for_action(c, true), 'matched and done is only a notification';

  c.matched_student_id := NULL; c.status := 'rejected'; c.rejected_at := now();
  ASSERT NOT public._callback_listed_for_action(c, true), 'rejected is only a notification';

  c := jsonb_populate_record(NULL::public.public_chat_callback_requests, '{"type":"lesson_schedule_request","status":"new","message":"Mon 5pm"}'::jsonb);
  ASSERT NOT public._callback_listed_for_action(c, true), 'lesson schedule requests are never in the action lists';

  BEGIN
    PERFORM public.approve_submission_edit_request(gen_random_uuid());
    RAISE EXCEPTION 'no check';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'Superadmin or all-branch password required', 'approve without sign-in: ' || SQLERRM;
  END;
  BEGIN
    PERFORM public.reject_submission_edit_request(gen_random_uuid());
    RAISE EXCEPTION 'no check';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'Superadmin or all-branch password required', 'reject without sign-in: ' || SQLERRM;
  END;
  BEGIN
    PERFORM public.access_submission_edit_decide('not-a-password', gen_random_uuid(), true);
    RAISE EXCEPTION 'no check';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM <> 'no check' AND SQLERRM <> 'Request not found', 'wrong password: ' || SQLERRM;
  END;

  PERFORM set_config('app.approval_actor', 'access-all', true);
  BEGIN
    PERFORM public.approve_submission_edit_request(gen_random_uuid());
    RAISE EXCEPTION 'no check';
  EXCEPTION WHEN raise_exception THEN
    ASSERT SQLERRM = 'Request not found', 'all-branch wrapper reaches the request lookup: ' || SQLERRM;
  END;
  PERFORM set_config('app.approval_actor', '', true);
END $tests$;
