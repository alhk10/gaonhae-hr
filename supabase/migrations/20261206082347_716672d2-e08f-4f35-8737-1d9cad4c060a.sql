DO $migration$
DECLARE
  definition text;
BEGIN
  SELECT pg_get_functiondef('public.get_public_grading_list(text,date,date)'::regprocedure) INTO definition;
  IF position('gps_src.amount, gps_src.proof_url' in definition) = 0 OR position('ii.total_amount, pay.proof_of_payment_url' in definition) = 0 THEN
    RAISE EXCEPTION 'Grading list definition changed; refusing an unsafe replacement';
  END IF;
  definition := replace(definition,
    'gps_src.amount, gps_src.proof_url',
    'CASE WHEN ii.id IS NOT NULL THEN round(coalesce(ii.total_amount, 0) * coalesce(i.total_amount, 0) / nullif((SELECT sum(x.total_amount) FROM public.invoice_items x WHERE x.invoice_id = i.id AND coalesce(x.metadata->>''refunded'', ''false'') <> ''true''), 0), 2) ELSE gps_src.amount END, gps_src.proof_url');
  definition := replace(definition,
    'ii.total_amount, pay.proof_of_payment_url',
    'round(coalesce(ii.total_amount, 0) * coalesce(i.total_amount, 0) / nullif((SELECT sum(x.total_amount) FROM public.invoice_items x WHERE x.invoice_id = i.id AND coalesce(x.metadata->>''refunded'', ''false'') <> ''true''), 0), 2), pay.proof_of_payment_url');
  definition := replace(definition,
    'WHERE gs.grading_date >= COALESCE(p_from, CURRENT_DATE - INTERVAL ''30 days'')',
    'WHERE coalesce(i.status, '''') <> ''cancelled'' AND coalesce(ii.metadata->>''refunded'', ''false'') <> ''true'' AND gs.grading_date >= COALESCE(p_from, CURRENT_DATE - INTERVAL ''30 days'')');
  definition := replace(definition,
    'WHERE i.created_by = ''public_hello_chat'' AND i.status <> ''cancelled''',
    'WHERE i.created_by = ''public_hello_chat'' AND i.status <> ''cancelled'' AND coalesce(ii.metadata->>''refunded'', ''false'') <> ''true''');
  EXECUTE definition;
END
$migration$;