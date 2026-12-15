DO $$
DECLARE c uuid; d uuid; e uuid; v uuid; h grading_registrations; sub grading_payment_submissions; n integer; off integer; x record; before_r jsonb; before_s jsonb;
BEGIN
 BEGIN
 SELECT * INTO h FROM grading_registrations WHERE id='fb73d72e-20ea-4f0f-963b-52f879b053e1';
 IF h.id IS NULL THEN RAISE EXCEPTION 'HOANG test entry missing'; END IF;
 SELECT * INTO sub FROM grading_payment_submissions WHERE resolved_grading_slot_id IS NOT NULL LIMIT 1;
 IF sub.id IS NULL THEN RAISE EXCEPTION 'submission test entry missing'; END IF;
 INSERT INTO grading_slots(branch_id,grading_date,grading_year,grading_term,slot_kind,status,belt_levels,title) VALUES('kembangan','2099-06-20',2099,2,'regular','active',ARRAY['Yellow'],'ROLLBACK original') RETURNING id INTO c;
 INSERT INTO grading_slots(branch_id,grading_date,grading_year,grading_term,slot_kind,status,belt_levels,is_hidden,title,available_branch_ids) VALUES('bukit-merah','2099-06-19',2099,2,'double_promotion','active',ARRAY['Yellow'],true,'ROLLBACK double',ARRAY['kembangan']) RETURNING id INTO d;
 SELECT count(*) INTO n FROM grading_slots;
 FOREACH off IN ARRAY ARRAY[-10,0,10] LOOP
 UPDATE grading_slots SET grading_date='2099-06-20'::date+off WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS DISTINCT FROM d THEN RAISE EXCEPTION 'eligible inclusive boundary %',off; END IF;
 END LOOP;
 FOREACH off IN ARRAY ARRAY[-11,11] LOOP
 UPDATE grading_slots SET grading_date='2099-06-20'::date+off WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'excluded outside boundary %',off; END IF;
 END LOOP;
 UPDATE grading_slots SET grading_date='2099-06-19',grading_year=2098 WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'wrong year'; END IF;
 UPDATE grading_slots SET grading_year=2099,grading_term=3 WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'wrong term'; END IF;
 UPDATE grading_slots SET grading_term=2,status='cancelled' WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'cancelled'; END IF;
 UPDATE grading_slots SET status='completed' WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'inactive'; END IF;
 UPDATE grading_slots SET status='active',belt_levels=ARRAY['Blue'] WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'belt restriction'; END IF;
 UPDATE grading_slots SET belt_levels=ARRAY['Yellow'],available_branch_ids='{}' WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'branch restriction'; END IF;
 UPDATE grading_slots SET available_branch_ids=ARRAY['kembangan'],min_age=100 WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'min age'; END IF;
 UPDATE grading_slots SET min_age=NULL,max_age=50 WHERE id=d;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS NOT NULL THEN RAISE EXCEPTION 'max age'; END IF;
 IF _double_testing_slot(c,'Yellow',NULL,'kembangan') IS NOT NULL THEN RAISE EXCEPTION 'unknown restricted age'; END IF;
 UPDATE grading_slots SET max_age=NULL WHERE id=d;
 INSERT INTO grading_slots(branch_id,grading_date,grading_year,grading_term,slot_kind,status,belt_levels,title) VALUES('kembangan','2099-06-21',2099,2,'double_promotion','active',ARRAY['Yellow'],'ROLLBACK tie') RETURNING id INTO e;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS DISTINCT FROM e THEN RAISE EXCEPTION 'home branch tie'; END IF;
 UPDATE grading_slots SET grading_date='2099-06-22' WHERE id=e;
 IF _double_testing_slot(c,'Yellow','2002-04-19','kembangan') IS DISTINCT FROM d THEN RAISE EXCEPTION 'nearest date'; END IF;
 UPDATE grading_slots SET status='completed' WHERE id=e;
 UPDATE grading_registrations SET grading_slot_id=c,original_grading_slot_id=NULL,original_term_id=NULL,remark=NULL,awaiting_next_slot=false WHERE id=h.id;
 PERFORM admin_update_grading_remark(h.id,'Double Testing');
 SELECT * INTO x FROM grading_registrations WHERE id=h.id;
 IF x.grading_slot_id IS DISTINCT FROM d OR x.original_grading_slot_id IS DISTINCT FROM c OR x.invoice_item_id IS DISTINCT FROM h.invoice_item_id OR x.result IS DISTINCT FROM h.result OR x.ready_for_grading IS DISTINCT FROM h.ready_for_grading OR x.term_id IS DISTINCT FROM h.term_id THEN RAISE EXCEPTION 'registration move preserves linked state'; END IF;
 PERFORM admin_update_grading_remark(h.id,'Double Testing');
 IF (SELECT original_grading_slot_id FROM grading_registrations WHERE id=h.id) IS DISTINCT FROM c THEN RAISE EXCEPTION 'original date must not slide'; END IF;
 PERFORM admin_update_grading_remark(h.id,NULL);
 IF (SELECT grading_slot_id FROM grading_registrations WHERE id=h.id) IS DISTINCT FROM c THEN RAISE EXCEPTION 'registration clear restores'; END IF;
 UPDATE grading_payment_submissions SET resolved_grading_slot_id=c,original_resolved_slot_id=NULL,branch_id='kembangan',current_belt='Yellow',date_of_birth='2002-04-19',remark=NULL,awaiting_next_slot=false WHERE id=sub.id;
 PERFORM admin_update_grading_submission_remark(sub.id,'Double Testing');
 SELECT * INTO x FROM grading_payment_submissions WHERE id=sub.id;
 IF x.resolved_grading_slot_id IS DISTINCT FROM d OR x.original_resolved_slot_id IS DISTINCT FROM c OR x.amount IS DISTINCT FROM sub.amount OR x.matched_invoice_id IS DISTINCT FROM sub.matched_invoice_id OR x.result IS DISTINCT FROM sub.result THEN RAISE EXCEPTION 'submission move preserves linked state'; END IF;
 PERFORM admin_update_grading_submission_remark(sub.id,'Double Testing');
 IF (SELECT original_resolved_slot_id FROM grading_payment_submissions WHERE id=sub.id) IS DISTINCT FROM c THEN RAISE EXCEPTION 'submission original date'; END IF;
 PERFORM admin_update_grading_submission_remark(sub.id,NULL);
 IF (SELECT resolved_grading_slot_id FROM grading_payment_submissions WHERE id=sub.id) IS DISTINCT FROM c THEN RAISE EXCEPTION 'submission clear restores'; END IF;
 UPDATE grading_slots SET status='completed' WHERE id=d;
 SELECT to_jsonb(r) INTO before_r FROM grading_registrations r WHERE id=h.id;
 SELECT to_jsonb(s) INTO before_s FROM grading_payment_submissions s WHERE id=sub.id;
 BEGIN PERFORM admin_update_grading_remark(h.id,'Double Testing'); RAISE EXCEPTION 'expected registration refusal'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'No suitable double slot found%' THEN RAISE; END IF; END;
 BEGIN PERFORM admin_update_grading_submission_remark(sub.id,'Double Testing'); RAISE EXCEPTION 'expected submission refusal'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'No suitable double slot found%' THEN RAISE; END IF; END;
 IF before_r IS DISTINCT FROM (SELECT to_jsonb(r) FROM grading_registrations r WHERE id=h.id) OR before_s IS DISTINCT FROM (SELECT to_jsonb(s) FROM grading_payment_submissions s WHERE id=sub.id) THEN RAISE EXCEPTION 'refusal changed row'; END IF;
 IF (SELECT count(*) FROM grading_slots)<>n+1 THEN RAISE EXCEPTION 'routing created a slot'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='rollback double testing checks';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 RAISE NOTICE 'double testing rollback regression checks passed';
END $$;DO $$
DECLARE r grading_registrations; s grading_payment_submissions; x record;
BEGIN
 BEGIN
 SELECT * INTO r FROM grading_registrations WHERE id='fb73d72e-20ea-4f0f-963b-52f879b053e1';
 PERFORM admin_update_grading_remark(r.id,'Medical Certificate');
 PERFORM admin_update_grading_remark(r.id,'Double Testing');
 IF (SELECT grading_slot_id FROM grading_registrations WHERE id=r.id) IS DISTINCT FROM r.grading_slot_id THEN RAISE EXCEPTION 'Medical Certificate to Double must use original day'; END IF;
 PERFORM admin_update_grading_remark(r.id,'Video Testing');
 IF NOT EXISTS(SELECT 1 FROM grading_registrations g JOIN grading_slots gs ON gs.id=g.grading_slot_id WHERE g.id=r.id AND gs.slot_kind='video_grading') THEN RAISE EXCEPTION 'Video Testing must still route'; END IF;
 PERFORM admin_update_grading_remark(r.id,'Double Testing');
 IF (SELECT grading_slot_id FROM grading_registrations WHERE id=r.id) IS DISTINCT FROM r.grading_slot_id THEN RAISE EXCEPTION 'Video to Double must use original day'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='rollback transitions';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL; END;
END $$;
