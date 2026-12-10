DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.admin_resolve_payment_shortage(uuid,text,text)'::regprocedure);
  d := replace(d, 'public.admin_resolve_payment_shortage(', 'public._impl_resolve_payment_shortage(');
  d := replace(d, 'IF NOT public.is_superadmin(v_who) THEN RAISE EXCEPTION ''Only superadmin can resolve payment shortages''; END IF;', 'v_who := coalesce(v_who, ''access:Hp97533488'');');
  EXECUTE d;
END $$;
REVOKE ALL ON FUNCTION public._impl_resolve_payment_shortage(uuid,text,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_resolve_payment_shortage(p_password text, p_payment_id uuid, p_action text, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  PERFORM public._impl_resolve_payment_shortage(p_payment_id, p_action, p_note);
END $$;
REVOKE ALL ON FUNCTION public.access_resolve_payment_shortage(text,uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_resolve_payment_shortage(text,uuid,text,text) TO anon, authenticated;