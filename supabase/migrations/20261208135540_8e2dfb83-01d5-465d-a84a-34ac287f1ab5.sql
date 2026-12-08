CREATE OR REPLACE FUNCTION public._line_refund_gross(p_unit numeric, p_qty numeric, p_rate numeric, p_tax numeric, p_total numeric, p_cust numeric, p_disc numeric)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
DECLARE d numeric := least(0, coalesce(p_disc,0)); lst numeric := round(coalesce(p_unit,0)*coalesce(p_qty,1),2); b numeric; n numeric;
BEGIN
  IF p_rate > 0 AND p_rate < 1 THEN
    b := round(p_total - coalesce(p_tax,0),2);
    n := CASE WHEN abs(b-lst) < 0.05 AND d < 0 THEN greatest(0,b+d) ELSE b END;
    RETURN CASE WHEN abs(n-b) < 0.005 THEN round(p_total,2) ELSE round(n*(1+p_rate),2) END;
  END IF;
  b := p_total;
  IF p_cust IS NOT NULL AND p_cust < b THEN b := p_cust; END IF;
  RETURN round(greatest(0,b+d) + coalesce(p_tax,0),2);
END $$;

DO $do$
DECLARE src text;
BEGIN
  src := pg_get_functiondef('public._refund_line_item'::regproc);
  src := replace(src,
    'v_amt := round(((it.total_amount*v_factor + it.tax_amount)/v_qty)*v_rq, 2);',
    'v_amt := round((public._line_refund_gross(it.unit_price, it.quantity, it.tax_rate, it.tax_amount, it.total_amount, nullif(it.metadata->>''customer_line_total'','''')::numeric, v_disc)/v_qty)*v_rq, 2);
  v_amt := greatest(0, least(v_amt, coalesce(inv.amount_paid,0) + coalesce(inv.balance_due,0) - coalesce((SELECT sum(c.amount) FROM student_credits c JOIN invoice_items x ON x.id::text=c.reference_id WHERE x.invoice_id=inv.id AND c.type=''item_refund''),0)));');
  IF position('_line_refund_gross' in src) = 0 THEN RAISE EXCEPTION 'patch did not apply'; END IF;
  EXECUTE src;
END $do$;