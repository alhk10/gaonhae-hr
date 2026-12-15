ALTER FUNCTION public.pay_public_chat_invoice(uuid, uuid, uuid[], text, text, text) RENAME TO _impl_pay_public_chat_invoice;
REVOKE ALL ON FUNCTION public._impl_pay_public_chat_invoice(uuid, uuid, uuid[], text, text, text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.pay_public_chat_invoice(
  p_session_id uuid, p_student_id uuid, p_invoice_ids uuid[], p_payment_method text,
  p_proof_url text, p_client_ref text, p_expected_total numeric DEFAULT NULL)
RETURNS TABLE(payment_count integer, total_amount numeric, credit_used numeric, cash_amount numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_owed numeric;
BEGIN
  -- The family pays what the pay screen showed: refuse when the invoices changed underneath it
  -- (for example an unpaid membership or early discount was undone while they were in the banking app).
  IF p_expected_total IS NOT NULL
     AND NOT (p_client_ref IS NOT NULL AND EXISTS (SELECT 1 FROM payments p WHERE p.client_ref LIKE p_client_ref || '%')) THEN
    IF NOT _validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
    SELECT coalesce(sum(x.balance_due), 0) INTO v_owed
      FROM (SELECT i.balance_due FROM invoices i WHERE i.id = ANY (p_invoice_ids) AND i.student_id = p_student_id FOR UPDATE) x;
    IF abs(round(v_owed, 2) - round(p_expected_total, 2)) >= 0.01 THEN
      RAISE EXCEPTION 'The amount to pay has changed to %. Please check the amount before submitting.', to_char(v_owed, 'FM999999990.00')
        USING HINT = 'HELLO_AMOUNT_CHANGED';
    END IF;
  END IF;
  RETURN QUERY SELECT * FROM _impl_pay_public_chat_invoice(p_session_id, p_student_id, p_invoice_ids, p_payment_method, p_proof_url, p_client_ref);
END $function$;

REVOKE ALL ON FUNCTION public.pay_public_chat_invoice(uuid, uuid, uuid[], text, text, text, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pay_public_chat_invoice(uuid, uuid, uuid[], text, text, text, numeric) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.pay_public_chat_invoice(uuid, uuid, uuid[], text, text, text, numeric) IS
  '/hello payment: validates the chat session itself (families are not signed in), refuses when p_expected_total differs from the invoices'' balance, then records the payment.';