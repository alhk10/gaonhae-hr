DO $$
DECLARE d text;
BEGIN
 SELECT pg_get_functiondef('public._access_report_rows(date,date,text,text)'::regprocedure) INTO d;
 d:=replace(d,'THEN round(slice_cents/100.0*credits/nullif(paid,0),2)', 'THEN public._report_cents(round(cents*credits/nullif(paid,0))::bigint,CASE WHEN cat=''Classes'' THEN slice::integer-first_week ELSE 0 END,CASE WHEN cat=''Classes'' THEN slice::integer-first_week+1 ELSE 1 END,CASE WHEN cat=''Classes'' THEN coalesce(last_week,first_week+quantity-1)-first_week+1 ELSE 1 END)/100.0');
 d:=replace(d,'THEN round(slice_cents/100.0*pending_paid/nullif(paid,0),2)', 'THEN public._report_cents(round(cents*pending_paid/nullif(paid,0))::bigint,CASE WHEN cat=''Classes'' THEN slice::integer-first_week ELSE 0 END,CASE WHEN cat=''Classes'' THEN slice::integer-first_week+1 ELSE 1 END,CASE WHEN cat=''Classes'' THEN coalesce(last_week,first_week+quantity-1)-first_week+1 ELSE 1 END)/100.0');
 EXECUTE d;
 SELECT pg_get_functiondef('report_private.access_sales_report(text,date,date,text,text,text,text,integer,integer)'::regprocedure) INTO d;
 d:=replace(d,'WHERE coalesce(c.name,'''')<>''Discount''),', 'WHERE coalesce(c.name,'''')<>''Discount'' UNION ALL SELECT ''Competitions'',''competition:''||id::text,name FROM competition_events UNION ALL SELECT ''Seminars'',''seminar:''||id::text,name FROM seminar_events),');
 EXECUTE d;
END $$;
DO $$
DECLARE t timestamptz:=clock_timestamp(); n integer;
BEGIN
 SELECT count(*) INTO n FROM public._access_report_rows('2026-12-01','2026-12-31',NULL,'');
 IF extract(epoch FROM clock_timestamp()-t)>8 THEN RAISE EXCEPTION 'Report needs optimisation: % seconds',extract(epoch FROM clock_timestamp()-t); END IF;
END $$;