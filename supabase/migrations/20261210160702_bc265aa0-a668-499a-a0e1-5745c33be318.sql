CREATE OR REPLACE FUNCTION public.notifications_mark_seen_many(p_kind text, p_ref_ids text[], p_password text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_who text := public._notif_actor(p_password); n integer;
BEGIN
  IF p_kind NOT IN ('auto_payment','callback') THEN RAISE EXCEPTION 'Unknown notification kind'; END IF;
  INSERT INTO notification_seen(kind, ref_id, seen_by) SELECT p_kind, x, v_who FROM unnest(p_ref_ids) x ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.notifications_mark_seen_many(text,text[],text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notifications_mark_seen_many(text,text[],text) TO anon, authenticated;