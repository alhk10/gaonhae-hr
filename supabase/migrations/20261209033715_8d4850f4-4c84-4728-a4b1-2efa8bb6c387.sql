DO $$ DECLARE s text; BEGIN
  s := pg_get_functiondef('public.hello_apply_prepay_discount(uuid,uuid,uuid[])'::regprocedure);
  s := replace(s, 'lower(coalesce(c.name, p.category, ''''))', 'lower(coalesce(c.name, ''''))');
  EXECUTE s;
END $$;