CREATE OR REPLACE FUNCTION public._le_invoice_total() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE v_tot numeric; v_tax numeric; v_paid numeric; v_all boolean;
BEGIN
  IF COALESCE(NEW.discount_amount, 0) <> 0 THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM invoice_items ii JOIN limited_edition_products l ON l.product_id = ii.product_id WHERE ii.invoice_id = NEW.id) THEN RETURN NEW; END IF;
  SELECT round(SUM(total_amount), 2), round(SUM(COALESCE(tax_amount, 0)), 2) INTO v_tot, v_tax FROM invoice_items WHERE invoice_id = NEW.id;
  IF v_tot IS NULL OR v_tot = NEW.total_amount THEN RETURN NEW; END IF;
  NEW.total_amount := v_tot; NEW.tax_amount := v_tax; NEW.subtotal := v_tot - v_tax;
  NEW.balance_due := GREATEST(round(v_tot - COALESCE(NEW.amount_paid, 0), 2), 0);
  IF NEW.status NOT IN ('cancelled','draft') THEN
    v_paid := COALESCE(NEW.amount_paid, 0);
    SELECT COUNT(*) > 0 AND bool_and(verification_status = 'verified') INTO v_all
      FROM payments WHERE invoice_id = NEW.id AND COALESCE(verification_status,'pending') <> 'rejected';
    NEW.status := CASE WHEN NEW.balance_due > 0.009 THEN (CASE WHEN v_paid > 0 THEN 'partially_paid' ELSE 'unpaid' END)
                       WHEN v_all THEN 'verified' ELSE 'paid' END;
  END IF;
  RETURN NEW;
END $$;
SELECT public.recalc_invoice_from_payments('f0d114cf-e784-4f59-a666-f3f2801a2363');