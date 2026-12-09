CREATE OR REPLACE FUNCTION public._school_fees_list_all(p_branch_id text DEFAULT NULL::text, p_status text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, created_at timestamp with time zone, student_id uuid, student_name text, contact_name text, contact_email text, contact_dob text, reference_number text, branch_id text, branch_name text, category text, items jsonb, amount numeric, payment_method text, proof_url text, status text, invoice_id uuid, invoice_number text, invoice_status text, payment_id uuid, payment_number text, payment_verification_status text, source text, origin text, scan_amount numeric, extra_proofs jsonb, paid_total numeric, overpayment_request_status text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT b.id, b.created_at, b.student_id, b.student_name, b.contact_name, b.contact_email, b.contact_dob, b.reference_number,
    b.branch_id, b.branch_name, b.category, b.items, b.amount, b.payment_method, b.proof_url, b.status, b.invoice_id,
    b.invoice_number, b.invoice_status, b.payment_id, b.payment_number, b.payment_verification_status, b.source, b.origin,
    b.scan_amount, b.extra_proofs,
    -- Invoice rows: this row's screenshot amount(s) (0 if its payment was rejected) plus every other non-rejected payment on the invoice
    CASE WHEN b.paid_total IS NULL OR b.invoice_id IS NULL OR b.source <> 'hello' OR b.payment_id IS NULL THEN b.paid_total
      ELSE (CASE WHEN b.payment_verification_status = 'rejected' THEN 0 ELSE b.paid_total END)
        + COALESCE((SELECT sum(p.amount) FROM public.payments p
          WHERE p.invoice_id = b.invoice_id AND p.id <> b.payment_id
            AND COALESCE(p.verification_status,'pending') <> 'rejected'), 0) END,
    b.overpayment_request_status
  FROM public._school_fees_list_base(p_branch_id, p_status) b
$$;
REVOKE ALL ON FUNCTION public._school_fees_list_all(text,text) FROM PUBLIC, anon, authenticated;