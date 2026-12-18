-- Run as an authorised database test session; every change is rolled back.
BEGIN;
DO $$
DECLARE
 lines jsonb := '[{"key":"p","label":"Individual Poomsae","kind":"category","amount":100,"coaching_amount":120},{"key":"k","label":"Individual Kyorugi","kind":"category","amount":100,"coaching_amount":120},{"key":"m","label":"Mix Pair","kind":"category","amount":90,"coaching_amount":120},{"key":"b","label":"Kyukpa","kind":"category","amount":30,"coaching_amount":60}]';
 q jsonb; chosen jsonb; e uuid; r public.competition_payment_submissions; row_id uuid; key text; err text;
BEGIN
 FOREACH key IN ARRAY ARRAY['p','k','m'] LOOP
  q := public._competition_category_quote(lines,jsonb_build_array(jsonb_build_object('key',key)),true,true,false,.09);
  IF (q->>'coaching_amount')::numeric <>130.8 THEN RAISE EXCEPTION 'Standard category coaching failed: %',key; END IF;
 END LOOP;
 q:=public._competition_category_quote(lines,'[{"key":"b"}]',true,true,false,.09);
 IF (q->>'amount')::numeric<>98.10 OR (q->>'coaching_amount')::numeric<>65.40 THEN RAISE EXCEPTION 'Kyukpa-only price failed'; END IF;
 q:=public._competition_category_quote(lines,'[{"key":"p"},{"key":"k"},{"key":"m"},{"key":"b"}]',true,true,false,.09);
 IF (q->>'coaching_amount')::numeric<>130.80 OR (q->>'amount')::numeric<>479.60 THEN RAISE EXCEPTION 'Multiple categories must charge highest fee only'; END IF;
 q:=public._competition_category_quote(lines,'[{"key":"b"}]',true,true,true,.09);
 IF (q->>'amount')::numeric<>90 THEN RAISE EXCEPTION 'GST-inclusive failed'; END IF;
 q:=public._competition_category_quote(lines,'[{"key":"b"}]',false,false,false,.09);
 IF (q->>'amount')::numeric<>32.70 THEN RAISE EXCEPTION 'Optional coaching failed'; END IF;
 BEGIN
  PERFORM public._competition_category_quote(lines,'[{"key":"p"},{"key":"p"}]',true,true,false,.09);
  RAISE EXCEPTION 'Duplicate categories accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM='Duplicate categories accepted' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public._competition_category_quote(lines,'[{"key":"unknown"}]',true,true,false,.09);
  RAISE EXCEPTION 'Unknown category accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM='Unknown category accepted' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public.admin_save_competition_pricing_event('{}',NULL);
  RAISE EXCEPTION 'Unauthorised save accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM='Unauthorised save accepted' THEN RAISE; END IF; END;
 INSERT INTO public.competition_events(name,is_active,coaching_label,coaching_amount,coaching_required,coaching_pricing_mode,extra_lines,gst_inclusive)
 VALUES('CATEGORY COACHING ROLLBACK TEST',true,'Coaching Fee',120,true,'highest_category',lines,false) RETURNING id INTO e;
 chosen:='[{"key":"b"}]';
 q:=public._competition_category_quote(lines,chosen,true,true,false,public.gst_rate_for_branch('yishun'));
 SELECT id INTO row_id FROM public.submit_competition_payment(jsonb_build_object('client_ref',gen_random_uuid()::text,'event_id',e,'first_name','ROLLBACK','last_name','COACHING TEST','branch_id','yishun','payment_method','paynow','proof_url','','amount',q->'amount','coaching_amount',q->'coaching_amount','extra_lines',q->'extra_lines'));
 SELECT * INTO r FROM public.competition_payment_submissions WHERE id=row_id;
 IF r.amount<>(q->>'amount')::numeric OR r.amount_net<>(q->>'amount_net')::numeric OR r.gst_amount<>(q->>'gst_amount')::numeric THEN RAISE EXCEPTION 'Saved submission snapshot does not tally'; END IF;
 IF r.coaching_label<>'Coaching Fee' THEN RAISE EXCEPTION 'Coaching label not saved'; END IF;
 BEGIN
  PERFORM public.submit_competition_payment(jsonb_build_object('client_ref',gen_random_uuid()::text,'event_id',e,'first_name','ALTERED','last_name','COACHING TEST','branch_id','yishun','payment_method','paynow','proof_url','','amount',q->'amount','coaching_amount',999,'extra_lines',q->'extra_lines'));
  RAISE EXCEPTION 'Altered coaching accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM='Altered coaching accepted' THEN RAISE; END IF; END;
 BEGIN
  PERFORM public.submit_competition_payment(jsonb_build_object('client_ref',gen_random_uuid()::text,'event_id',e,'first_name','ALTERED','last_name','ENTRY TEST','branch_id','yishun','payment_method','paynow','proof_url','','amount',q->'amount','coaching_amount',q->'coaching_amount','extra_lines',jsonb_set(q->'extra_lines','{0,amount}','1')));
  RAISE EXCEPTION 'Altered entry fee accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM='Altered entry fee accepted' THEN RAISE; END IF; END;
 UPDATE public.competition_events SET extra_lines=jsonb_set(lines,'{3,coaching_amount}','70') WHERE id=e;
 BEGIN
  PERFORM public.submit_competition_payment(jsonb_build_object('client_ref',gen_random_uuid()::text,'event_id',e,'first_name','STALE','last_name','COACHING TEST','branch_id','yishun','payment_method','paynow','proof_url','','amount',q->'amount','coaching_amount',q->'coaching_amount','extra_lines',q->'extra_lines'));
  RAISE EXCEPTION 'Stale checkout accepted';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM='Stale checkout accepted' THEN RAISE; END IF; END;
 RAISE NOTICE 'Category coaching, submission snapshot, altered prices, stale checkout and unauthorised save checks passed';
END $$;
DO $$
DECLARE e uuid; subid uuid; inv uuid; sid uuid; q jsonb; lines jsonb:='[{"key":"p","label":"Individual Poomsae","kind":"category","amount":100,"coaching_amount":120},{"key":"b","label":"Kyukpa","kind":"category","amount":30,"coaching_amount":60}]'; total numeric; n integer;
BEGIN
 INSERT INTO public.competition_events(name,is_active,coaching_label,coaching_amount,coaching_required,coaching_pricing_mode,extra_lines,gst_inclusive) VALUES('CATEGORY COACHING INVOICE ROLLBACK TEST',true,'Coaching Fee',120,true,'highest_category',lines,false) RETURNING id INTO e;
 q:=public._competition_category_quote(lines,'[{"key":"p"},{"key":"b"}]',true,true,false,public.gst_rate_for_branch('yishun'));
 SELECT id INTO subid FROM public.submit_competition_payment(jsonb_build_object('client_ref',gen_random_uuid()::text,'event_id',e,'first_name','ROLLBACK','last_name','INVOICE TEST','branch_id','yishun','payment_method','paynow','proof_url','','amount',q->'amount','coaching_amount',q->'coaching_amount','extra_lines',q->'extra_lines'));
 SELECT id INTO sid FROM public.students WHERE branch_id='yishun' AND status='active' LIMIT 1;
 IF sid IS NULL THEN RAISE EXCEPTION 'No student available for rollback trial'; END IF;
 PERFORM set_config('app.auto_invoice','on',true);
 UPDATE public.competition_payment_submissions SET matched_student_id=sid,status='verified' WHERE id=subid;
 SELECT matched_invoice_id INTO inv FROM public.competition_payment_submissions WHERE id=subid;
 IF inv IS NULL THEN inv:=public.admin_import_competition_submission(subid,'rollback_test'); END IF;
 SELECT total_amount INTO total FROM public.invoices WHERE id=inv;
 IF total<>(q->>'amount')::numeric THEN RAISE EXCEPTION 'Invoice total mismatch'; END IF;
 SELECT count(*),sum(total_amount) INTO n,total FROM public.invoice_items WHERE invoice_id=inv;
 IF n<>3 OR total<>(q->>'amount')::numeric THEN RAISE EXCEPTION 'Expected one coaching and two category lines'; END IF;
END $$;
ROLLBACK;
