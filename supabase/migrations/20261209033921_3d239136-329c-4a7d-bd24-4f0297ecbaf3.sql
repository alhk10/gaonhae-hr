DO $$ DECLARE s text; o text := 'v_rate := greatest(v_rate, coalesce(li.tax_rate,0));'; BEGIN
  s := pg_get_functiondef('public.hello_apply_prepay_discount(uuid,uuid,uuid[])'::regprocedure);
  IF position(o in s) = 0 THEN RAISE EXCEPTION 'pattern not found'; END IF;
  s := replace(s, o, 'v_rate := greatest(v_rate, CASE WHEN coalesce(li.tax_rate,0) < 1 THEN coalesce(li.tax_rate,0) * 100 ELSE li.tax_rate END);');
  EXECUTE s;
END $$;