DO $mig$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE proname='_guards_auto_invoice' AND pronamespace='public'::regnamespace;
  n := replace(d, $x$v_ltax := CASE WHEN v_rate > 0 THEN _tax_floor(v_line * v_rate) ELSE 0 END;$x$,
    $x$v_ltax := CASE WHEN v_rate <= 0 THEN 0
                     WHEN abs(COALESCE(NEW.total,0) - COALESCE(NEW.subtotal,0)) < 0.005 THEN _tax_floor(v_line - v_line / (1 + v_rate))
                     ELSE _tax_floor(v_line * v_rate) END;$x$);
  n := replace(n, $x$v_rate, v_ltax, v_line + v_ltax,$x$,
    $x$v_rate, v_ltax, CASE WHEN abs(COALESCE(NEW.total,0) - COALESCE(NEW.subtotal,0)) < 0.005 THEN v_line ELSE v_line + v_ltax END,$x$);
  n := replace(n, $x$UPDATE invoices SET subtotal = v_sub, tax_amount = NEW.total - v_sub,$x$,
    $x$UPDATE invoices SET subtotal = CASE WHEN abs(COALESCE(NEW.total,0) - COALESCE(NEW.subtotal,0)) < 0.005 THEN NEW.total - v_tax ELSE v_sub END,
    tax_amount = CASE WHEN abs(COALESCE(NEW.total,0) - COALESCE(NEW.subtotal,0)) < 0.005 THEN v_tax ELSE NEW.total - v_sub END,$x$);
  IF n = d THEN RAISE EXCEPTION 'pattern not found'; END IF;
  EXECUTE n;
END $mig$;