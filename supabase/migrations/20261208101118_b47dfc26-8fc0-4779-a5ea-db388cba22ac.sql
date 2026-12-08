DO $$ DECLARE d text; BEGIN
  d := pg_get_functiondef('public.get_public_invoice_full(uuid)'::regprocedure);
  d := replace(d, '''refunded'', COALESCE(it.metadata->>''refunded'',''false'') = ''true'',',
    '''refunded'', COALESCE(it.metadata->>''refunded'',''false'') = ''true'',
        ''size_variant'', COALESCE(NULLIF(it.metadata->>''size'', ''''), it.size_variant), ''design'', it.metadata->>''design'',');
  IF position('size_variant' in d) = 0 THEN RAISE EXCEPTION 'patch failed'; END IF;
  EXECUTE d;
END $$;