CREATE OR REPLACE FUNCTION public._guards_record_payment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_inv invoices%ROWTYPE; v_method text;
BEGIN
  IF NEW.invoice_id IS NULL OR NEW.sale_status <> 'verified' THEN RETURN NEW; END IF;
  SELECT * INTO v_inv FROM invoices WHERE id = NEW.invoice_id;
  IF NOT FOUND OR v_inv.status = 'cancelled' OR COALESCE(v_inv.total_amount,0) <= 0 THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM payments WHERE invoice_id = NEW.invoice_id) THEN RETURN NEW; END IF;
  v_method := CASE WHEN NEW.payment_method IN ('cash','card','bank_transfer','paynow','cheque') THEN NEW.payment_method ELSE 'paynow' END;
  INSERT INTO payments (invoice_id, payment_number, payment_method, amount, payment_date, reference_number,
    proof_of_payment_url, notes, processed_by, created_by, is_verified, verification_status, verified_by, verified_at)
  VALUES (NEW.invoice_id, 'PAY-GP-' || COALESCE(NULLIF(NEW.reference_number,''), substr(NEW.id::text,1,8)) || '-' || substr(gen_random_uuid()::text,1,4),
    v_method, v_inv.total_amount, (NEW.created_at AT TIME ZONE 'Asia/Singapore')::date, NEW.reference_number,
    NEW.proof_url, 'Payment from Uniforms & Guards order ' || COALESCE(NEW.reference_number,''),
    'guards order', 'guards order', true, 'verified', 'guards order', COALESCE(NEW.updated_at, now()));
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guards_record_payment ON public.guards_purchases;
CREATE TRIGGER trg_guards_record_payment AFTER INSERT OR UPDATE OF invoice_id, sale_status ON public.guards_purchases
FOR EACH ROW EXECUTE FUNCTION public._guards_record_payment();

-- Auto-invoice no longer writes paid amounts directly; the payment above drives recalculation.
DO $do$
DECLARE d text := pg_get_functiondef('public._guards_auto_invoice'::regproc);
BEGIN
  d := replace(d, 'amount_paid = NEW.total, balance_due = 0, status = ''verified'' WHERE id = v_inv;', 'balance_due = NEW.total WHERE id = v_inv;');
  IF position('balance_due = NEW.total WHERE id = v_inv' in d) = 0 THEN RAISE EXCEPTION 'patch failed'; END IF;
  EXECUTE d;
END $do$;

-- Backfill: one verified payment per guards-order invoice that shows paid but has no payment rows.
DO $b$
DECLARE r record;
BEGIN
  FOR r IN SELECT DISTINCT ON (g.invoice_id) g.id, g.invoice_id, i.amount_paid
    FROM guards_purchases g JOIN invoices i ON i.id = g.invoice_id
    WHERE i.amount_paid > 0 AND i.status <> 'cancelled' AND COALESCE(i.notes,'') LIKE 'Created from guards purchase %'
      AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id)
    ORDER BY g.invoice_id, g.created_at
  LOOP
    INSERT INTO payments (invoice_id, payment_number, payment_method, amount, payment_date, reference_number,
      proof_of_payment_url, notes, processed_by, created_by, is_verified, verification_status, verified_by, verified_at)
    SELECT g.invoice_id, 'PAY-GP-' || COALESCE(NULLIF(g.reference_number,''), substr(g.id::text,1,8)) || '-' || substr(gen_random_uuid()::text,1,4),
      CASE WHEN g.payment_method IN ('cash','card','bank_transfer','paynow','cheque') THEN g.payment_method ELSE 'paynow' END,
      r.amount_paid, (g.created_at AT TIME ZONE 'Asia/Singapore')::date, g.reference_number, g.proof_url,
      'Backfilled from Uniforms & Guards order ' || COALESCE(g.reference_number,''),
      'guards order', 'guards order', true, 'verified', 'guards order', g.updated_at
    FROM guards_purchases g WHERE g.id = r.id;
  END LOOP;
END $b$;