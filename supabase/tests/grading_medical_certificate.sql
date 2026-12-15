-- Trial run (rolled back): Medical Certificate moves a grading entry to the next suitable slot,
-- waits when none exists, moves when one is created, and returns when the remark is cleared.
DO $$
DECLARE b record; x record; v_slot uuid;
BEGIN
  BEGIN
    SELECT r.id, r.grading_slot_id slot, r.invoice_item_id item, r.term_id, r.current_belt, gs.branch_id sb, coalesce(r.branch_id::text, st.branch_id::text) br
      INTO b FROM grading_registrations r JOIN grading_slots gs ON gs.id = r.grading_slot_id JOIN students st ON st.id = r.student_id
     WHERE r.remark IS NULL AND r.result IS NULL AND gs.slot_kind = 'regular' AND r.invoice_item_id IS NOT NULL
       AND _next_grading_slot(r.grading_slot_id, r.current_belt, st.date_of_birth, coalesce(r.branch_id::text, st.branch_id::text)) IS NULL
       AND NOT EXISTS (SELECT 1 FROM grading_registrations o JOIN grading_slots og ON og.id = o.grading_slot_id
                       WHERE o.student_id = r.student_id AND o.id <> r.id AND og.grading_date > gs.grading_date)
     ORDER BY gs.grading_date DESC LIMIT 1;
    IF b.id IS NULL THEN RAISE EXCEPTION 'no candidate entry'; END IF;
    PERFORM admin_update_grading_remark(b.id, 'Medical Certificate');
    SELECT grading_slot_id, awaiting_next_slot w INTO x FROM grading_registrations WHERE id = b.id;
    IF x.grading_slot_id <> b.slot OR NOT x.w THEN RAISE EXCEPTION 'should wait in its slot'; END IF;
    INSERT INTO grading_slots (branch_id, grading_date, start_time, end_time, title, belt_levels, is_hidden, slot_kind, status, available_branch_ids)
      VALUES (b.sb, current_date + 400, '10:00', '10:30', 'TRIAL hidden', ARRAY[b.current_belt], true, 'regular', 'active', ARRAY[b.br]);
    IF NOT (SELECT awaiting_next_slot FROM grading_registrations WHERE id = b.id) THEN RAISE EXCEPTION 'hidden slot must not move it'; END IF;
    INSERT INTO grading_slots (branch_id, grading_date, start_time, end_time, title, belt_levels, is_hidden, slot_kind, status, available_branch_ids)
      VALUES (b.sb, current_date + 401, '10:00', '10:30', 'TRIAL slot', ARRAY[b.current_belt], false, 'regular', 'active', ARRAY[b.br]) RETURNING id INTO v_slot;
    SELECT grading_slot_id, original_grading_slot_id o, awaiting_next_slot w, invoice_item_id, remark INTO x FROM grading_registrations WHERE id = b.id;
    IF x.grading_slot_id <> v_slot OR x.o <> b.slot OR x.w OR x.invoice_item_id <> b.item OR x.remark <> 'Medical Certificate' THEN
      RAISE EXCEPTION 'should move to the new slot keeping fee and remark'; END IF;
    PERFORM admin_update_grading_remark(b.id, NULL);
    SELECT grading_slot_id, original_grading_slot_id o, term_id INTO x FROM grading_registrations WHERE id = b.id;
    IF x.grading_slot_id <> b.slot OR x.o IS NOT NULL OR x.term_id IS DISTINCT FROM b.term_id THEN RAISE EXCEPTION 'clearing should return it'; END IF;
    RAISE EXCEPTION 'undo trial';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo trial' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'grading_medical_certificate ok';
END $$;
