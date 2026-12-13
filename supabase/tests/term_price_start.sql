-- Rollback-only regression checks. Run as migration owner, never via a public RPC.
-- Each test subtransaction ends with a caught sentinel; no invoice/session persists.
DO $tests$
DECLARE
 v_session uuid; v_student uuid := 'ec8af9a4-bfb3-49f6-8fbe-2b6e8a66df64';
 v_product uuid := '6c5daf8d-7022-4735-b1a0-2856b87f5755';
 v_term record; v_invoice uuid; v_price numeric; v_total numeric; v_tax numeric;
 v_n int; v_existing text; v_after text;
BEGIN
 SELECT md5(coalesce(string_agg(id::text||':'||subtotal||':'||tax_amount||':'||total_amount||':'||status,'|' ORDER BY id),''))
 INTO v_existing FROM public.invoices;
 -- Hold the date-dependent lock on for deterministic 2026 tests.
 BEGIN
  EXECUTE $fn$CREATE OR REPLACE FUNCTION public._prepay_2027_locked(p_on date)
   RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $body$ SELECT true $body$$fn$;
  FOR v_term IN SELECT id, name, start_date FROM public.term_calendars WHERE branch_id='balmoral' AND year=2027 ORDER BY start_date LOOP
   IF public._gst_inclusive('Singapore',v_term.start_date) THEN RAISE EXCEPTION 'Future term GST unlocked in 2026: %',v_term.name; END IF;
   IF public._product_term_price(v_product,'balmoral',v_term.id) IS NOT NULL THEN RAISE EXCEPTION 'Future term price unlocked in 2026: %',v_term.name; END IF;
   BEGIN
    INSERT INTO public.public_chat_sessions(matched_student_id,branch_id) VALUES(v_student,'balmoral') RETURNING id INTO v_session;
    -- A forged new/stale browser price must not override the 2026 price.
    SELECT invoice_id INTO v_invoice FROM public.submit_public_chat_invoice(v_session,v_student,'balmoral','school fees',
      jsonb_build_array(jsonb_build_object('product_id',v_product,'term_id',v_term.id,'term_name',v_term.name,'qty',4,'unit_price',999,'payment_plan','four_weeks')),
      212.55,'paynow',NULL,gen_random_uuid()::text);
    SELECT unit_price INTO v_price FROM public.invoice_items WHERE invoice_id=v_invoice AND product_id=v_product;
    SELECT total_amount,tax_amount INTO v_total,v_tax FROM public.invoices WHERE id=v_invoice;
    IF v_price<>48.75 OR v_total<>212.55 OR v_tax<>17.55 THEN RAISE EXCEPTION '2026 checkout wrong for %: %, %, %',v_term.name,v_price,v_total,v_tax; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback checkout';
   EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
   END;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX002', MESSAGE='rollback simulated 2026';
 EXCEPTION WHEN SQLSTATE 'ZX002' THEN NULL;
 END;
 -- Simulate the year-end lock being off. The public RPC must work as anon.
 BEGIN
  EXECUTE $fn$CREATE OR REPLACE FUNCTION public._prepay_2027_locked(p_on date)
   RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $body$ SELECT false $body$$fn$;
  EXECUTE 'SET LOCAL ROLE anon';
  SELECT count(*) INTO v_n FROM public.get_term_unit_prices('balmoral') WHERE product_id=v_product AND unit_price=53.75;
  EXECUTE 'RESET ROLE';
  IF v_n<>4 THEN RAISE EXCEPTION 'Public scheduled price not available for all four terms: %',v_n; END IF;
  SELECT id,name,start_date INTO v_term FROM public.term_calendars WHERE branch_id='balmoral' AND year=2027 AND term_number=2;
  INSERT INTO public.public_chat_sessions(matched_student_id,branch_id) VALUES(v_student,'balmoral') RETURNING id INTO v_session;
  SELECT invoice_id INTO v_invoice FROM public.submit_public_chat_invoice(v_session,v_student,'balmoral','school fees',
    jsonb_build_array(jsonb_build_object('product_id',v_product,'term_id',v_term.id,'term_name',v_term.name,'qty',4,'unit_price',48.75,'payment_plan','four_weeks')),
    215.00,'paynow',NULL,gen_random_uuid()::text);
  SELECT unit_price INTO v_price FROM public.invoice_items WHERE invoice_id=v_invoice AND product_id=v_product;
  SELECT total_amount INTO v_total FROM public.invoices WHERE id=v_invoice;
  IF v_price<>53.75 OR v_total<>215 THEN RAISE EXCEPTION '2027 checkout not using new scheduled price: %, %',v_price,v_total; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX003', MESSAGE='rollback simulated 2027';
 EXCEPTION WHEN SQLSTATE 'ZX003' THEN NULL;
 END;
 SELECT md5(coalesce(string_agg(id::text||':'||subtotal||':'||tax_amount||':'||total_amount||':'||status,'|' ORDER BY id),''))
 INTO v_after FROM public.invoices;
 IF v_existing<>v_after THEN RAISE EXCEPTION 'Existing invoices changed'; END IF;
 IF position('v_line_incl := true;' in pg_get_functiondef('public.submit_public_chat_invoice(uuid,uuid,text,text,jsonb,numeric,text,text,text)'::regprocedure))=0 THEN RAISE EXCEPTION 'Membership inclusive override missing'; END IF;
 RAISE NOTICE 'PASS: four 2026 future-term checkouts, forged price corrected, public 2027 prices, 2027 checkout, no saved invoice changed';
END $tests$;
