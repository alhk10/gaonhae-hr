DO $$
DECLARE d text;
BEGIN
 SELECT pg_get_functiondef('public._access_report_rows(date,date,text,text)'::regprocedure) INTO d;
 IF position('round(slice_cents/100.0*credits/nullif(paid,0),2)' IN d)=0 THEN RAISE EXCEPTION 'Expected report funding calculation missing'; END IF;
 d:=replace(d,'round(slice_cents/100.0*credits/nullif(paid,0),2)', 'CASE WHEN cat IN (''Classes'',''Grading'') THEN round(slice_cents/100.0*credits/nullif(paid,0),2) WHEN EXISTS(SELECT 1 FROM pay q WHERE q.id::text=slice AND q.payment_method=''credit'') THEN slice_cents/100.0 ELSE 0 END');
 d:=replace(d,'round(slice_cents/100.0*pending_paid/nullif(paid,0),2)', 'CASE WHEN cat IN (''Classes'',''Grading'') THEN round(slice_cents/100.0*pending_paid/nullif(paid,0),2) WHEN EXISTS(SELECT 1 FROM pay q WHERE q.id::text=slice AND q.vs<>''verified'') THEN slice_cents/100.0 ELSE 0 END');
 d:=replace(d, 'WHEN pc=''Competition'' THEN ''Competitions'' WHEN pc=''Holiday Programmes, Seminars & Courses'' THEN ''Seminars''', 'WHEN pc=''Competition'' OR (ce_id IS NOT NULL AND product_id IS NULL) THEN ''Competitions'' WHEN pc=''Holiday Programmes, Seminars & Courses'' OR (se_id IS NOT NULL AND product_id IS NULL) THEN ''Seminars''');
 d:=replace(d,'concat_ws('' · '',pn,nullif(size_variant,'''')', 'concat_ws('' · '',CASE WHEN pc IN (''Competition'',''Holiday Programmes, Seminars & Courses'') OR (product_id IS NULL AND (ce_id IS NOT NULL OR se_id IS NOT NULL)) THEN coalesce(nullif(description,''''),pn) ELSE pn END,nullif(size_variant,'''')');
 EXECUTE d;
 SELECT pg_get_functiondef('report_private.access_sales_report(text,date,date,text,text,text,text,integer,integer)'::regprocedure) INTO d;
 d:=replace(d,'details AS (SELECT * FROM rows WHERE (p_group IS NULL OR group_key=p_group) AND (p_item IS NULL OR item_key=p_item))', 'details AS (SELECT category,group_key,group_label,item_key,item_label,item_id,invoice_id,invoice_number,student_id,student_name,branch_id,branch_name,currency,report_date,held_date,sum(quantity) quantity,sum(amount) amount,sum(credit) credit,sum(pending) pending,sum(refund) refund,review FROM rows WHERE (p_group IS NULL OR group_key=p_group) AND (p_item IS NULL OR item_key=p_item) GROUP BY category,group_key,group_label,item_key,item_label,item_id,invoice_id,invoice_number,student_id,student_name,branch_id,branch_name,currency,report_date,held_date,review)');
 EXECUTE d;
END $$;
DO $$
DECLARE n integer; a numeric; b numeric;
BEGIN
 IF public._report_month('2027-01-02',1)<>'2027-01-01'::date OR public._report_month('2027-01-02',4)<>'2027-01-01'::date OR public._report_month('2027-01-02',5)<>'2027-02-01'::date OR public._report_month('2027-01-02',12)<>'2027-03-01'::date THEN RAISE EXCEPTION 'Four-week reporting failed'; END IF;
 SELECT sum(public._report_cents(10001,w-1,w,12)) INTO a FROM generate_series(1,12) w;
 IF a<>10001 THEN RAISE EXCEPTION 'Cent allocation lost value'; END IF;
 SELECT sum(public._report_cents(10001,w-1,w,12)) INTO a FROM generate_series(1,4) w;
 SELECT sum(public._report_cents(10001,w-1,w,12)) INTO b FROM generate_series(5,8) w;
 IF abs(a-b)>1 THEN RAISE EXCEPTION 'Monthly rounding inconsistent'; END IF;
 IF (date_trunc('month','2026-12-20'::date)+interval '1 month')::date<>'2027-01-01'::date THEN RAISE EXCEPTION 'Grading year boundary failed'; END IF;
 SELECT count(*) INTO n FROM public._access_report_rows('2026-12-01','2026-12-31',NULL,'');
 IF n=0 THEN RAISE EXCEPTION 'Saved December report unexpectedly empty'; END IF;
 IF EXISTS(SELECT 1 FROM public._access_report_rows('2026-12-01','2026-12-31',NULL,'') r JOIN invoices i ON i.id=r.invoice_id WHERE i.status NOT IN ('paid','verified') OR round(i.balance_due*100)<>0) THEN RAISE EXCEPTION 'Unpaid invoice included'; END IF;
 IF EXISTS(SELECT 1 FROM public._access_report_rows('2026-12-01','2026-12-31',NULL,'') WHERE review IS NOT NULL AND amount<>0) THEN RAISE EXCEPTION 'Review item inflated totals'; END IF;
 IF has_function_privilege('anon','public._access_report_rows(date,date,text,text)','EXECUTE') OR has_function_privilege('authenticated','public._access_report_rows(date,date,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Internal report exposed'; END IF;
 BEGIN PERFORM public.access_sales_report('', '2026-12-01','2026-12-31'); RAISE EXCEPTION 'Unauthorised report returned'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='Unauthorised report returned' THEN RAISE; END IF; END;
END $$;