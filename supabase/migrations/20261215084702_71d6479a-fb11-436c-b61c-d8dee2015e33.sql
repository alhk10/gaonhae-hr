CREATE OR REPLACE FUNCTION public._double_testing_slot(p_slot uuid,p_belt text,p_dob date,p_branch text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT gs.id FROM grading_slots gs JOIN grading_slots cur ON cur.id=p_slot
 WHERE gs.slot_kind='double_promotion' AND coalesce(gs.status,'active')='active'
 AND gs.grading_date BETWEEN cur.grading_date-10 AND cur.grading_date+10
 AND gs.grading_year=cur.grading_year AND gs.grading_term=cur.grading_term
 AND (coalesce(cardinality(gs.belt_levels),0)=0 OR EXISTS(SELECT 1 FROM unnest(gs.belt_levels) b WHERE lower(btrim(b))=lower(btrim(p_belt))))
 AND (gs.branch_id::text=p_branch OR p_branch=ANY(coalesce(gs.available_branch_ids::text[],'{}')))
 AND (gs.min_age IS NULL OR (p_dob IS NOT NULL AND extract(year FROM age(gs.grading_date,p_dob))>=gs.min_age))
 AND (gs.max_age IS NULL OR (p_dob IS NOT NULL AND extract(year FROM age(gs.grading_date,p_dob))<=gs.max_age))
 ORDER BY abs(gs.grading_date-cur.grading_date),(gs.branch_id::text=p_branch) DESC,gs.grading_date,gs.start_time NULLS LAST,gs.id LIMIT 1
$$;
REVOKE ALL ON FUNCTION public._double_testing_slot(uuid,text,date,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public._double_testing_slot(uuid,text,date,text) TO service_role;
CREATE OR REPLACE FUNCTION public._double_promotion_slot(p_slot_id uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT _double_testing_slot(s.id,s.belt_levels[1],NULL,s.branch_id::text) FROM grading_slots s WHERE s.id=p_slot_id
$$;
CREATE OR REPLACE FUNCTION public.admin_update_grading_remark(p_registration_id uuid,p_remark text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r grading_registrations; v_new text:=nullif(btrim(p_remark),''); v_l text:=lower(coalesce(v_new,'')); v_dp uuid; v_src uuid; v_back uuid; v_was_mc boolean; v_dob date; v_branch text; v_belt text;
BEGIN
 SELECT * INTO r FROM grading_registrations WHERE id=p_registration_id FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 v_was_mc:=lower(coalesce(r.remark,''))='medical certificate';
 v_back:=CASE WHEN r.original_term_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM grading_registrations o WHERE o.student_id=r.student_id AND o.term_id=r.original_term_id AND o.id<>r.id) THEN r.original_term_id ELSE r.term_id END;
 IF v_l='double testing' THEN
   v_src:=coalesce(r.original_grading_slot_id,r.grading_slot_id);
   SELECT date_of_birth,coalesce(r.branch_id::text,s.branch_id::text),coalesce(r.current_belt,s.current_belt) INTO v_dob,v_branch,v_belt FROM students s WHERE s.id=r.student_id;
   v_dp:=_double_testing_slot(v_src,v_belt,v_dob,v_branch);
   IF v_dp IS NULL THEN RAISE EXCEPTION 'No suitable double slot found in this term within 10 days of the original grading date. Choose another slot or create one separately.'; END IF;
   UPDATE grading_registrations SET remark=v_new,grading_slot_id=v_dp,original_grading_slot_id=CASE WHEN v_dp<>v_src THEN v_src END,awaiting_next_slot=false,term_id=CASE WHEN v_was_mc THEN v_back ELSE term_id END,original_term_id=CASE WHEN v_was_mc THEN NULL ELSE original_term_id END WHERE id=r.id;
 ELSIF v_l='medical certificate' AND r.grading_slot_id IS NOT NULL THEN
   IF v_was_mc AND (r.original_grading_slot_id IS NOT NULL OR r.awaiting_next_slot) THEN RETURN; END IF;
   UPDATE grading_registrations SET remark=v_new WHERE id=r.id;
   PERFORM _grading_medical_route_reg(r.id);
 ELSIF v_l='video testing' AND r.grading_slot_id IS NOT NULL THEN
   v_src:=CASE WHEN v_was_mc AND r.original_grading_slot_id IS NOT NULL THEN r.original_grading_slot_id ELSE r.grading_slot_id END;
   v_dp:=_video_grading_slot(v_src);
   UPDATE grading_registrations SET remark=v_new,original_grading_slot_id=CASE WHEN v_src<>r.grading_slot_id THEN CASE WHEN v_src<>v_dp THEN v_src END ELSE coalesce(original_grading_slot_id,CASE WHEN grading_slot_id<>v_dp THEN grading_slot_id END) END,grading_slot_id=v_dp,awaiting_next_slot=false,term_id=CASE WHEN v_was_mc THEN v_back ELSE term_id END,original_term_id=CASE WHEN v_was_mc THEN NULL ELSE original_term_id END WHERE id=r.id;
 ELSIF r.original_grading_slot_id IS NOT NULL THEN
   UPDATE grading_registrations SET remark=v_new,grading_slot_id=original_grading_slot_id,original_grading_slot_id=NULL,awaiting_next_slot=false,term_id=v_back,original_term_id=NULL WHERE id=r.id;
 ELSE UPDATE grading_registrations SET remark=v_new,awaiting_next_slot=false WHERE id=r.id;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.admin_update_grading_submission_remark(p_submission_id uuid,p_remark text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r grading_payment_submissions; v_new text:=nullif(btrim(p_remark),''); v_l text:=lower(coalesce(v_new,'')); v_dp uuid; v_src uuid; v_was_mc boolean; v_dob date; v_branch text; v_belt text;
BEGIN
 SELECT * INTO r FROM grading_payment_submissions WHERE id=p_submission_id FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 v_was_mc:=lower(coalesce(r.remark,''))='medical certificate';
 IF v_l='double testing' THEN
   v_src:=coalesce(r.original_resolved_slot_id,r.resolved_grading_slot_id);
   SELECT coalesce(r.date_of_birth,s.date_of_birth),coalesce(r.branch_id::text,s.branch_id::text),coalesce(r.current_belt,s.current_belt) INTO v_dob,v_branch,v_belt FROM (SELECT 1) dummy LEFT JOIN students s ON s.id=r.matched_student_id;
   v_dp:=_double_testing_slot(v_src,v_belt,v_dob,v_branch);
   IF v_dp IS NULL THEN RAISE EXCEPTION 'No suitable double slot found in this term within 10 days of the original grading date. Choose another slot or create one separately.'; END IF;
   UPDATE grading_payment_submissions SET remark=v_new,resolved_grading_slot_id=v_dp,original_resolved_slot_id=CASE WHEN v_dp<>v_src THEN v_src END,awaiting_next_slot=false WHERE id=r.id;
 ELSIF v_l='medical certificate' AND r.resolved_grading_slot_id IS NOT NULL THEN
   IF v_was_mc AND (r.original_resolved_slot_id IS NOT NULL OR r.awaiting_next_slot) THEN RETURN; END IF;
   UPDATE grading_payment_submissions SET remark=v_new WHERE id=r.id;
   PERFORM _grading_medical_route_sub(r.id);
 ELSIF v_l='video testing' AND r.resolved_grading_slot_id IS NOT NULL THEN
   v_src:=CASE WHEN v_was_mc AND r.original_resolved_slot_id IS NOT NULL THEN r.original_resolved_slot_id ELSE r.resolved_grading_slot_id END;
   v_dp:=_video_grading_slot(v_src);
   UPDATE grading_payment_submissions SET remark=v_new,original_resolved_slot_id=CASE WHEN v_src<>r.resolved_grading_slot_id THEN CASE WHEN v_src<>v_dp THEN v_src END ELSE coalesce(original_resolved_slot_id,CASE WHEN resolved_grading_slot_id<>v_dp THEN resolved_grading_slot_id END) END,resolved_grading_slot_id=v_dp,awaiting_next_slot=false WHERE id=r.id;
 ELSIF r.original_resolved_slot_id IS NOT NULL THEN
   UPDATE grading_payment_submissions SET remark=v_new,resolved_grading_slot_id=original_resolved_slot_id,original_resolved_slot_id=NULL,awaiting_next_slot=false WHERE id=r.id;
 ELSE UPDATE grading_payment_submissions SET remark=v_new,awaiting_next_slot=false WHERE id=r.id;
 END IF;
END $$;
COMMENT ON FUNCTION public._double_testing_slot(uuid,text,date,text) IS 'Private read-only same-term +/-10-day eligible existing double-slot selection. Never creates slots.';