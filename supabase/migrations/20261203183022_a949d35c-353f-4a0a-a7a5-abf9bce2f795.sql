ALTER FUNCTION public.get_public_school_fees_list(text, text) RENAME TO _school_fees_list_all;

CREATE FUNCTION public.get_public_school_fees_list(p_branch_id text DEFAULT NULL, p_status text DEFAULT NULL)
RETURNS TABLE(id uuid, created_at timestamp with time zone, student_id uuid, student_name text, contact_name text, contact_email text, contact_dob text, reference_number text, branch_id text, branch_name text, category text, items jsonb, amount numeric, payment_method text, proof_url text, status text, invoice_id uuid, invoice_number text, invoice_status text, payment_id uuid, payment_number text, payment_verification_status text, source text, origin text, scan_amount numeric, extra_proofs jsonb, paid_total numeric, overpayment_request_status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT a.id, a.created_at, a.student_id, a.student_name, a.contact_name, a.contact_email, a.contact_dob, a.reference_number,
    a.branch_id, a.branch_name, a.category, e.items, a.amount, a.payment_method, a.proof_url, a.status, a.invoice_id,
    a.invoice_number, a.invoice_status, a.payment_id, a.payment_number, a.payment_verification_status, a.source, a.origin,
    a.scan_amount, a.extra_proofs, a.paid_total, a.overpayment_request_status
  FROM public._school_fees_list_all(p_branch_id, p_status) a
  CROSS JOIN LATERAL (
    SELECT jsonb_agg(it || jsonb_build_object('category', pc.name) ORDER BY ord) AS items,
           bool_or(pc.name = 'Classes') AS has_class
    FROM jsonb_array_elements(COALESCE(a.items,'[]'::jsonb)) WITH ORDINALITY AS t(it, ord)
    LEFT JOIN public.products p ON p.id::text = t.it->>'product_id'
    LEFT JOIN public.product_categories pc ON pc.id = p.category_id
  ) e
  WHERE e.has_class;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_school_fees_list(text, text) TO anon, authenticated, service_role;