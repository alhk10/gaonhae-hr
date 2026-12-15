DO $$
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