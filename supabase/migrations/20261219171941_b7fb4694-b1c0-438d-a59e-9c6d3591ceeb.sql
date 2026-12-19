DO $patch$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.hello_submit_membership_payment(uuid,uuid,uuid[],text,uuid,text,text,text,numeric)'::regprocedure);
 d:=replace(d,'RETURNS TABLE(payment_count integer, total_amount numeric, credit_used numeric, cash_amount numeric)', 'RETURNS TABLE(payment_count integer, total_amount numeric, credit_used numeric, cash_amount numeric, invoice_ids uuid[], invoice_numbers text[])');
 d:=replace(d,$old$coalesce(sum(p.amount) FILTER(WHERE p.payment_method<>'credit'),0)::numeric FROM payments$old$, $new$coalesce(sum(p.amount) FILTER(WHERE p.payment_method<>'credit'),0)::numeric,array_agg(DISTINCT i.id),array_agg(DISTINCT i.invoice_number) FROM payments$new$);
 d:=replace(d,'RETURN QUERY SELECT * FROM pay_public_chat_invoice(p_session_id,p_student_id,v_ids,p_payment_method,p_proof_url,p_client_ref,p_expected_total);', 'RETURN QUERY SELECT q.*,v_ids,ARRAY(SELECT i.invoice_number FROM invoices i WHERE i.id=ANY(v_ids) ORDER BY i.created_at) FROM pay_public_chat_invoice(p_session_id,p_student_id,v_ids,p_payment_method,p_proof_url,p_client_ref,p_expected_total) q;');
 DROP FUNCTION public.hello_submit_membership_payment(uuid,uuid,uuid[],text,uuid,text,text,text,numeric);
 EXECUTE d;
END $patch$;
REVOKE ALL ON FUNCTION public.hello_submit_membership_payment(uuid,uuid,uuid[],text,uuid,text,text,text,numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.hello_submit_membership_payment(uuid,uuid,uuid[],text,uuid,text,text,text,numeric) TO anon,authenticated;
COMMENT ON FUNCTION public.hello_submit_membership_payment(uuid,uuid,uuid[],text,uuid,text,text,text,numeric) IS 'Intentional public /hello checkout API: validates recognized student session and invoice ownership before access; serializes retry references; creates membership and payment atomically. Anonymous callers cannot create an unpaid membership or access another student invoice.';