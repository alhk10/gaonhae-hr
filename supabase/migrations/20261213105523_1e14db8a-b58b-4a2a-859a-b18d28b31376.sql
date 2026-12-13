DO $$
DECLARE d text; a text := '''tax_amount'', it.tax_amount,';
BEGIN
  SELECT pg_get_functiondef('public.get_public_invoice_detail(uuid)'::regprocedure) INTO d;
  IF position('''tax_rate''' in d) = 0 THEN
    IF position(a in d) = 0 THEN RAISE EXCEPTION 'anchor missing in get_public_invoice_detail'; END IF;
    d := replace(d, a, a || '
        ''tax_rate'', it.tax_rate,');
    EXECUTE d;
  END IF;
END $$;