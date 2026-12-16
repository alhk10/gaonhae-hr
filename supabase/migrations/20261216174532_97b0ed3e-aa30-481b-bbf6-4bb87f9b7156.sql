-- 1. Student credit applied on a staff invoice is a verified Credit payment.
DO $do$
DECLARE d text; o text := $o$      INSERT INTO public.payments (invoice_id, amount, payment_date, payment_method, notes, created_by)
      VALUES (v_invoice_id, v_apply, current_date, 'bank_transfer',
        'Auto-applied from student credit balance', v_actor);$o$;
  n text := $n$      INSERT INTO public.payments (invoice_id, amount, payment_date, payment_method, notes, created_by,
        is_verified, verification_status, verified_by, verified_at)
      VALUES (v_invoice_id, v_apply, current_date, 'credit',
        'Auto-applied from student credit balance', v_actor, true, 'verified', 'auto_credit', now());$n$;
BEGIN
  d := pg_get_functiondef('public.create_access_invoice(jsonb)'::regprocedure);
  IF position(o in d) = 0 THEN RAISE EXCEPTION 'create_access_invoice credit insert not found'; END IF;
  EXECUTE replace(d, o, n);
END $do$;

-- 2. Verifying an order never records a payment for a staff invoice.
DO $do$
DECLARE d text; o text := 'IF NEW.invoice_id IS NULL OR NEW.sale_status <> ''verified'' THEN RETURN NEW; END IF;';
BEGIN
  d := pg_get_functiondef('public._guards_record_payment()'::regprocedure);
  IF position(o in d) = 0 THEN RAISE EXCEPTION '_guards_record_payment guard not found'; END IF;
  EXECUTE replace(d, o, o || E'\n  IF NEW.payment_method = ''invoice'' THEN RETURN NEW; END IF;');
END $do$;

-- 3. A staff-invoice order can only be verified when its invoice is fully paid and verified.
CREATE OR REPLACE FUNCTION public._invoice_paid_and_verified(p_invoice uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM invoices i WHERE i.id = p_invoice AND i.status IN ('paid','verified')
      AND round(COALESCE(i.balance_due,0) * 100) <= 0
      AND (COALESCE(i.total_amount,0) <= 0 OR EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id
            AND COALESCE(p.verification_status,'pending') = 'verified'))
      AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id
            AND COALESCE(p.verification_status,'pending') = 'pending'));
$$;
REVOKE ALL ON FUNCTION public._invoice_paid_and_verified(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._guards_block_unpaid_verify()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.sale_status = 'verified' AND NEW.payment_method = 'invoice' AND NEW.invoice_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR COALESCE(OLD.sale_status,'') <> 'verified')
     AND NOT public._invoice_paid_and_verified(NEW.invoice_id) THEN
    RAISE EXCEPTION 'No payment has been received for this invoice';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guards_block_unpaid_verify ON public.guards_purchases;
CREATE TRIGGER trg_guards_block_unpaid_verify BEFORE INSERT OR UPDATE OF sale_status ON public.guards_purchases
  FOR EACH ROW EXECUTE FUNCTION public._guards_block_unpaid_verify();

-- 4. The order follows its invoice: verified only once paid in full with every payment verified.
DO $do$
DECLARE d text;
  o1 text := $o$v_status := CASE WHEN v_inv.status IN ('paid', 'verified') THEN 'verified' WHEN v_inv.status = 'cancelled' THEN 'cancelled' ELSE 'pending_verification' END;$o$;
  n1 text := $n$v_status := CASE WHEN public._invoice_paid_and_verified(p_inv) THEN 'verified' WHEN v_inv.status = 'cancelled' THEN 'cancelled' ELSE 'pending_verification' END;$n$;
  o2 text := 'total = v_tot, sale_status = v_status,';
  n2 text := $n$total = v_tot, sale_status = CASE WHEN sale_status = 'verified' AND v_inv.status IN ('paid','verified') THEN 'verified' ELSE v_status END,$n$;
BEGIN
  d := pg_get_functiondef('public._le_sync_invoice(uuid)'::regprocedure);
  IF position(o1 in d) = 0 OR position(o2 in d) = 0 THEN RAISE EXCEPTION '_le_sync_invoice text not found'; END IF;
  EXECUTE replace(replace(d, o1, n1), o2, n2);
END $do$;

-- Payments verified after the invoice was already paid must still release the order.
CREATE OR REPLACE FUNCTION public._guards_follow_payment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.invoice_id IS NOT NULL AND EXISTS (SELECT 1 FROM guards_purchases g WHERE g.invoice_id = NEW.invoice_id
       AND g.notes = 'Staff invoice' AND g.sale_status = 'pending_verification') THEN
    PERFORM public._le_sync_invoice(NEW.invoice_id);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS zzz_guards_follow_payment ON public.payments;
CREATE TRIGGER zzz_guards_follow_payment AFTER INSERT OR UPDATE OF verification_status, amount ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public._guards_follow_payment();

-- 5. Staff Verify on an order: staff-invoice orders verify the invoice's payments, never the order alone.
CREATE OR REPLACE FUNCTION public.public_set_guards_status(p_id uuid, p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE g public.guards_purchases%ROWTYPE;
BEGIN
  IF p_status NOT IN ('verified','rejected','pending_verification','cancelled') THEN
    RAISE EXCEPTION 'Invalid status %', p_status;
  END IF;
  SELECT * INTO g FROM public.guards_purchases WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Purchase not found'; END IF;

  IF g.payment_method = 'invoice' AND g.invoice_id IS NOT NULL THEN
    IF p_status <> 'verified' THEN
      RAISE EXCEPTION 'This order follows its invoice. Edit or cancel the invoice instead.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.invoice_id = g.invoice_id
                   AND COALESCE(p.verification_status,'pending') <> 'rejected') THEN
      RAISE EXCEPTION 'No payment has been received for this invoice';
    END IF;
    PERFORM public.admin_verify_school_fees_submission(g.invoice_id, 'staff');
    PERFORM public._le_sync_invoice(g.invoice_id);
    RETURN;
  END IF;

  UPDATE public.guards_purchases SET sale_status = p_status WHERE id = p_id;
END;
$function$;

-- 6. Verifying an invoice needs a recorded payment.
DO $do$
DECLARE d text; o text := E'    v_invoice_id := p_id;  -- invoice-backed School fees row';
BEGIN
  d := pg_get_functiondef('public.admin_verify_school_fees_submission(uuid, text)'::regprocedure);
  IF position(o in d) = 0 THEN RAISE EXCEPTION 'school fees verify text not found'; END IF;
  EXECUTE replace(d, o, o || E'\n    IF NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.invoice_id = p_id AND COALESCE(p.verification_status,''pending'') <> ''rejected'') THEN\n      RAISE EXCEPTION ''No payment has been received for this invoice'';\n    END IF;');
END $do$;

-- 7. Order list reports whether the invoice has a payment waiting to be checked.
DROP FUNCTION public.get_public_guards_purchase_list();
CREATE FUNCTION public.get_public_guards_purchase_list()
 RETURNS TABLE(id uuid, reference_number text, first_name text, last_name text, date_of_birth date, branch_id text, branch_name text, gender text, current_belt text, email text, phone text, items jsonb, subtotal numeric, gst_amount numeric, total numeric, payment_method text, proof_url text, sale_status text, collected boolean, collected_at timestamp with time zone, collected_by text, matched_student_id uuid, invoice_id uuid, notes text, variant_selections jsonb, created_at timestamp with time zone, updated_at timestamp with time zone, invoice_status text, invoice_number text, collected_signature_url text, invoice_payment_pending boolean)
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
    gp.created_at, gp.updated_at, i.status::text, i.invoice_number, gp.collected_signature_url,
    EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = gp.invoice_id AND COALESCE(p.verification_status,'pending') = 'pending')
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
    i.created_at, i.updated_at, i.status::text, i.invoice_number, NULL::text,
    EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id AND COALESCE(p.verification_status,'pending') = 'pending')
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