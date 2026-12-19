CREATE OR REPLACE FUNCTION public.hello_submit_membership_payment(p_session_id uuid, p_student_id uuid, p_invoice_ids uuid[], p_tier text, p_target_invoice_id uuid, p_payment_method text, p_proof_url text, p_client_ref text, p_expected_total numeric)
RETURNS TABLE(payment_count integer, total_amount numeric, credit_used numeric, cash_amount numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $fn$
DECLARE v_added jsonb; v_ids uuid[] := coalesce(p_invoice_ids, ARRAY[]::uuid[]); v_id uuid; v_expected numeric;
BEGIN
 IF NOT _validate_public_chat_session(p_session_id,p_student_id,NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
 IF p_client_ref IS NULL OR p_client_ref !~ '^[A-Za-z0-9_-]{8,100}$' THEN RAISE EXCEPTION 'Invalid checkout reference'; END IF;
 IF p_expected_total IS NULL OR p_expected_total <= 0 THEN RAISE EXCEPTION 'Invalid checkout amount'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('hello-checkout:' || p_student_id::text || ':' || p_client_ref,0));
 IF EXISTS (SELECT 1 FROM payments p WHERE left(p.client_ref,length(p_client_ref)+1)=p_client_ref || ':') THEN
   IF EXISTS (SELECT 1 FROM payments p JOIN invoices i ON i.id=p.invoice_id WHERE left(p.client_ref,length(p_client_ref)+1)=p_client_ref || ':' AND i.student_id <> p_student_id) THEN RAISE EXCEPTION 'Invalid checkout reference'; END IF;
   RETURN QUERY SELECT count(*)::integer,coalesce(sum(p.amount),0)::numeric,coalesce(sum(p.amount) FILTER(WHERE p.payment_method='credit'),0)::numeric,coalesce(sum(p.amount) FILTER(WHERE p.payment_method<>'credit'),0)::numeric FROM payments p JOIN invoices i ON i.id=p.invoice_id WHERE left(p.client_ref,length(p_client_ref)+1)=p_client_ref || ':' AND i.student_id=p_student_id;
   RETURN;
 END IF;
 IF EXISTS (SELECT 1 FROM unnest(v_ids) x WHERE NOT EXISTS (SELECT 1 FROM invoices i WHERE i.id=x AND i.student_id=p_student_id)) THEN RAISE EXCEPTION 'Invoice not found'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('membership:' || p_student_id::text,0));
 IF p_target_invoice_id IS NULL THEN
   IF cardinality(v_ids) <> 0 THEN RAISE EXCEPTION 'Invalid standalone checkout'; END IF;
   IF coalesce((hello_membership_offer(p_session_id,p_student_id)->>'eligible')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Membership is no longer available. Please refresh your invoices.'; END IF;
   v_added := hello_add_membership(p_session_id,p_student_id,p_tier);
   v_ids := ARRAY[(v_added->>'invoice_id')::uuid];
 ELSE
   IF NOT p_target_invoice_id=ANY(v_ids) THEN RAISE EXCEPTION 'Target invoice not selected'; END IF;
   v_added := hello_add_membership_to_invoice(p_session_id,p_student_id,p_target_invoice_id,p_tier);
   v_id := (v_added->>'invoice_id')::uuid;
   IF NOT v_id=ANY(v_ids) THEN v_ids := array_append(v_ids,v_id); END IF;
 END IF;
 -- Reapply the same temporary early discounts after membership adjustment has restored its snapshot.
 IF p_target_invoice_id IS NOT NULL THEN PERFORM hello_apply_prepay_discount(p_session_id,p_student_id,p_invoice_ids); END IF;
 SELECT sum(i.balance_due) INTO v_expected FROM invoices i WHERE i.id=ANY(v_ids) AND i.student_id=p_student_id;
 IF abs(round(v_expected,2)-round(p_expected_total,2))>=0.01 THEN RAISE EXCEPTION 'The amount to pay has changed. Please review your checkout.'; END IF;
 RETURN QUERY SELECT * FROM pay_public_chat_invoice(p_session_id,p_student_id,v_ids,p_payment_method,p_proof_url,p_client_ref,p_expected_total);
 -- A successful transaction must contain a payment for every new invoice, including credit-only checkouts.
 IF EXISTS (SELECT 1 FROM invoices i WHERE i.id=ANY(v_ids) AND NOT EXISTS(SELECT 1 FROM payments p WHERE p.invoice_id=i.id)) THEN RAISE EXCEPTION 'Payment was not recorded'; END IF;
 DELETE FROM hello_membership_adjustments WHERE session_id=p_session_id AND invoice_id=ANY(v_ids);
END $fn$;
REVOKE ALL ON FUNCTION public.hello_submit_membership_payment(uuid,uuid,uuid[],text,uuid,text,text,text,numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hello_submit_membership_payment(uuid,uuid,uuid[],text,uuid,text,text,text,numeric) TO anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.hello_add_membership(uuid,uuid,text), public.hello_add_membership_to_invoice(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.submit_public_chat_invoice(uuid,uuid,text,text,jsonb,numeric,text,text,text)'::regprocedure);
 IF position('IF NULLIF(trim(COALESCE(p_client_ref' IN d)=0 OR position('IF v_remaining > 0 AND p_payment_method NOT IN' IN d)=0 THEN RAISE EXCEPTION 'Checkout definition changed'; END IF;
 d:=replace(d,'  IF NULLIF(trim(COALESCE(p_client_ref', E'  IF p_client_ref IS NULL OR p_client_ref !~ ''^[A-Za-z0-9_-]{8,100}$'' THEN RAISE EXCEPTION ''Invalid checkout reference''; END IF;\n  PERFORM pg_advisory_xact_lock(hashtextextended(''hello-checkout:'' || p_student_id::text || '':'' || p_client_ref,0));\n\n  IF NULLIF(trim(COALESCE(p_client_ref');
 d:=replace(d, E'      AND i.internal_notes LIKE', E'      AND i.student_id = p_student_id\n      AND i.internal_notes LIKE');
 d:=replace(d,'  IF v_remaining > 0 AND p_payment_method NOT IN', E'  IF v_remaining > 0 AND nullif(btrim(p_proof_url),'''') IS NULL THEN RAISE EXCEPTION ''Proof of payment is required''; END IF;\n\n  IF v_remaining > 0 AND p_payment_method NOT IN');
 EXECUTE d;
END $patch$;