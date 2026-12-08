CREATE OR REPLACE FUNCTION public.get_submission_edit_request_context(p_ids uuid[])
RETURNS TABLE(request_id uuid, cur_amount numeric, cur_email text, cur_phone text, cur_payment_method text,
  invoice_number text, invoice_status text, invoice_total numeric, invoice_paid numeric, invoice_balance numeric, payment_count int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.submission_edit_requests%ROWTYPE; v_inv uuid;
BEGIN
  IF NOT public.is_superadmin(auth.jwt()->>'email') THEN RAISE EXCEPTION 'Not allowed'; END IF;
  FOR r IN SELECT * FROM public.submission_edit_requests WHERE id = ANY(p_ids) LOOP
    request_id := r.id; cur_amount := NULL; cur_email := NULL; cur_phone := NULL; cur_payment_method := NULL; v_inv := NULL;
    IF r.source = 'grading' THEN
      SELECT s.amount, s.email, s.payment_method INTO cur_amount, cur_email, cur_payment_method FROM grading_payment_submissions s WHERE s.id = r.record_id;
    ELSIF r.source = 'competition' THEN
      SELECT s.amount, s.email, s.payment_method INTO cur_amount, cur_email, cur_payment_method FROM competition_payment_submissions s WHERE s.id = r.record_id;
    ELSIF r.source = 'seminar' THEN
      SELECT s.amount, s.email, s.payment_method INTO cur_amount, cur_email, cur_payment_method FROM seminar_payment_submissions s WHERE s.id = r.record_id;
    ELSIF r.source = 'guards' THEN
      SELECT s.total, s.email, s.phone, s.payment_method, s.invoice_id INTO cur_amount, cur_email, cur_phone, cur_payment_method, v_inv FROM guards_purchases s WHERE s.id = r.record_id;
    ELSIF r.source = 'school_fees' THEN
      SELECT s.amount, s.items->0->>'contact_email', s.payment_method INTO cur_amount, cur_email, cur_payment_method FROM public_chat_payment_submissions s WHERE s.id = r.record_id;
    ELSIF r.source = 'school_fees_hello' THEN
      v_inv := r.record_id;
      SELECT p.amount, p.payment_method INTO cur_amount, cur_payment_method FROM payments p
       WHERE p.invoice_id = r.record_id AND p.payment_method <> 'credit' ORDER BY p.created_at DESC LIMIT 1;
    END IF;
    invoice_number := NULL; invoice_status := NULL; invoice_total := NULL; invoice_paid := NULL; invoice_balance := NULL; payment_count := NULL;
    IF v_inv IS NOT NULL THEN
      SELECT i.invoice_number, i.status, i.total_amount, i.amount_paid, i.balance_due,
             (SELECT count(*)::int FROM payments p WHERE p.invoice_id = i.id AND coalesce(p.status,'') <> 'rejected')
        INTO invoice_number, invoice_status, invoice_total, invoice_paid, invoice_balance, payment_count
        FROM invoices i WHERE i.id = v_inv;
    END IF;
    RETURN NEXT;
  END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.get_submission_edit_request_context(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_submission_edit_request_context(uuid[]) TO authenticated;