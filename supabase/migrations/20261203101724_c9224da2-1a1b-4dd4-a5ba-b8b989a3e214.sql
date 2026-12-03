CREATE OR REPLACE FUNCTION public._gst_inclusive(p_country text, p_on date)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE lower(coalesce(p_country,''))
    WHEN 'australia' THEN true
    WHEN 'singapore' THEN coalesce(p_on, CURRENT_DATE) >= DATE '2027-01-02'
    ELSE false END
$$;
GRANT EXECUTE ON FUNCTION public._gst_inclusive(text, date) TO anon, authenticated, service_role;

DO $mig$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE proname='submit_public_chat_invoice' AND pronamespace='public'::regnamespace;
  n := replace(d, $x$v_tax_inclusive := lower(COALESCE(v_branch_country, '')) = 'australia';$x$,
    $x$v_tax_inclusive := public._gst_inclusive(v_branch_country, GREATEST(CURRENT_DATE, COALESCE((SELECT max(tc.start_date) FROM public.term_calendars tc WHERE tc.id::text IN (SELECT NULLIF(e->>'term_id','') FROM jsonb_array_elements(p_items) e)), CURRENT_DATE)));$x$);
  IF n = d THEN RAISE EXCEPTION 'submit_public_chat_invoice pattern not found'; END IF;
  EXECUTE n;

  SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE proname='create_access_invoice' AND pronamespace='public'::regnamespace;
  n := replace(d, $x$WHEN v_country = 'Australia' THEN true
    ELSE false END;$x$, $x$ELSE public._gst_inclusive(v_country, v_issue) END;$x$);
  IF n = d THEN RAISE EXCEPTION 'create_access_invoice pattern not found'; END IF;
  EXECUTE n;

  SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE proname='create_external_invoice' AND pronamespace='public'::regnamespace;
  n := replace(d, $x$ELSE v_country = 'Australia' END;$x$, $x$ELSE public._gst_inclusive(v_country, CURRENT_DATE) END;$x$);
  IF n = d THEN RAISE EXCEPTION 'create_external_invoice pattern not found'; END IF;
  EXECUTE n;
END $mig$;