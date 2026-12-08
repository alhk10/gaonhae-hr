ALTER TABLE public.guards_purchases ADD COLUMN IF NOT EXISTS collected_signature_url text;

DROP FUNCTION IF EXISTS public.public_set_guards_collected(uuid, boolean, text);
CREATE FUNCTION public.public_set_guards_collected(p_id uuid, p_collected boolean, p_by text, p_collected_at timestamptz DEFAULT NULL, p_signature_url text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_row public.guards_purchases%ROWTYPE;
BEGIN
  UPDATE public.guards_purchases
  SET collected = p_collected,
      collected_at = CASE WHEN p_collected THEN COALESCE(p_collected_at, now()) ELSE NULL END,
      collected_by = CASE WHEN p_collected THEN p_by ELSE NULL END,
      collected_signature_url = CASE WHEN p_collected THEN p_signature_url ELSE NULL END
  WHERE id = p_id RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'Purchase not found'; END IF;
  RETURN jsonb_build_object('email', v_row.email, 'first_name', v_row.first_name, 'reference_number', v_row.reference_number);
END $$;
GRANT EXECUTE ON FUNCTION public.public_set_guards_collected(uuid, boolean, text, timestamptz, text) TO anon, authenticated, service_role;

-- Set size/colour on an invoice line behind a staff-invoice order (variant fields only; amounts untouched)
CREATE OR REPLACE FUNCTION public.public_set_guards_invoice_variant(p_id uuid, p_item_id uuid, p_size text, p_color text DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_inv uuid;
BEGIN
  SELECT invoice_id INTO v_inv FROM guards_purchases WHERE id = p_id AND notes = 'Staff invoice';
  IF v_inv IS NULL THEN RAISE EXCEPTION 'Order is not linked to a staff invoice'; END IF;
  UPDATE invoice_items SET size_variant = NULLIF(btrim(p_size), ''),
    metadata = CASE WHEN NULLIF(btrim(COALESCE(p_color, '')), '') IS NULL THEN COALESCE(metadata, '{}'::jsonb)
                    ELSE COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('design', btrim(p_color)) END,
    updated_at = now()
  WHERE id = p_item_id AND invoice_id = v_inv;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice line not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.public_set_guards_invoice_variant(uuid, uuid, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.public_set_guards_invoice_variant(uuid, uuid, text, text) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_public_guards_purchase_list();
CREATE FUNCTION public.get_public_guards_purchase_list()
 RETURNS TABLE(id uuid, reference_number text, first_name text, last_name text, date_of_birth date, branch_id text, branch_name text, gender text, current_belt text, email text, phone text, items jsonb, subtotal numeric, gst_amount numeric, total numeric, payment_method text, proof_url text, sale_status text, collected boolean, collected_at timestamp with time zone, collected_by text, matched_student_id uuid, invoice_id uuid, notes text, variant_selections jsonb, created_at timestamp with time zone, updated_at timestamp with time zone, invoice_status text, invoice_number text, collected_signature_url text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT * FROM (
  SELECT gp.id, gp.reference_number, gp.first_name, gp.last_name, gp.date_of_birth,
    gp.branch_id, b.name, gp.gender, gp.current_belt, gp.email, gp.phone,
    gp.items, gp.subtotal, gp.gst_amount, gp.total, gp.payment_method,
    COALESCE(gp.proof_url, (SELECT p.proof_of_payment_url FROM payments p WHERE p.invoice_id = gp.invoice_id
       AND p.proof_of_payment_url IS NOT NULL AND COALESCE(p.verification_status, '') <> 'rejected' ORDER BY p.created_at DESC LIMIT 1)),
    gp.sale_status, gp.collected, gp.collected_at, gp.collected_by,
    gp.matched_student_id, gp.invoice_id, gp.notes, gp.variant_selections,
    gp.created_at, gp.updated_at, i.status::text, i.invoice_number, gp.collected_signature_url
  FROM public.guards_purchases gp
  LEFT JOIN public.branches b ON b.id = gp.branch_id
  LEFT JOIN public.invoices i ON i.id = gp.invoice_id
  UNION ALL
  SELECT i.id, COALESCE(pay.payment_number, i.invoice_number), st.first_name, st.last_name, st.date_of_birth,
    i.branch_id, b.name, st.gender, st.current_belt, st.email, st.phone,
    (SELECT jsonb_agg(jsonb_build_object('product_id', ii.product_id, 'product_name', ii.description,
        'name', ii.description, 'size', ii.size_variant, 'qty', ii.quantity, 'quantity', ii.quantity,
        'unit_price', ii.unit_price, 'line_total', ii.total_amount))
     FROM public.invoice_items ii LEFT JOIN public.products p ON p.id = ii.product_id
     WHERE ii.invoice_id = i.id AND (p.category_id IN ('cb4591b5-71fc-49cd-85ba-fce2f7d5a90c','117cdc13-1296-4651-bc4b-f0449873cbf1') OR ii.metadata ? 'guards_package' AND ii.metadata->>'guards_package' IS NOT NULL)),
    i.subtotal, i.tax_amount, i.total_amount, pay.payment_method, pay.proof_of_payment_url,
    CASE WHEN i.status='cancelled' THEN 'cancelled'
         WHEN pay.verification_status='rejected' THEN 'rejected'
         WHEN pay.verification_status='verified' OR i.status IN ('verified','paid') THEN 'verified'
         ELSE 'pending_verification' END,
    false, NULL::timestamptz, NULL::text, i.student_id, i.id, 'Ordered via /hello', NULL::jsonb,
    i.created_at, i.updated_at, i.status::text, i.invoice_number, NULL::text
  FROM public.invoices i
  LEFT JOIN public.students st ON st.id = i.student_id
  LEFT JOIN public.branches b ON b.id = i.branch_id
  LEFT JOIN LATERAL (SELECT p.* FROM public.payments p WHERE p.invoice_id = i.id AND p.payment_method <> 'credit' ORDER BY p.created_at DESC LIMIT 1) pay ON true
  WHERE i.created_by = 'public_hello_chat'
    AND EXISTS (SELECT 1 FROM public.invoice_items ii LEFT JOIN public.products p ON p.id = ii.product_id
                WHERE ii.invoice_id = i.id AND (p.category_id IN ('cb4591b5-71fc-49cd-85ba-fce2f7d5a90c','117cdc13-1296-4651-bc4b-f0449873cbf1') OR ii.metadata->>'guards_package' IS NOT NULL))
    AND NOT EXISTS (SELECT 1 FROM public.guards_purchases g WHERE g.invoice_id = i.id)
  ) x ORDER BY x.created_at DESC;
$function$;
GRANT EXECUTE ON FUNCTION public.get_public_guards_purchase_list() TO anon, authenticated, service_role;