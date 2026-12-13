-- Rolled-back trial of the student merge (run in the SQL editor; the final RAISE undoes everything).
-- Expect: T1 kept record has 1 grading in the term with result=pass, fee_override=t, both history rows,
-- membership 2027 silver (higher tier wins), balmoral as extra branch, bank payer + certificate + progress card moved,
-- chosen birth date and mobile applied with the old mobile kept as alternate, removed record gone.
DO $$
DECLARE out text := ''; v jsonb; k uuid; n uuid; kreg uuid; v_term uuid; t text; id1 uuid;
BEGIN
  SELECT g.student_id, g.id, g.term_id INTO k, kreg, v_term FROM grading_registrations g
    WHERE lower(coalesce(g.result,''))='pass' AND g.term_id IS NOT NULL AND g.invoice_item_id IS NOT NULL
    ORDER BY g.created_at DESC LIMIT 1;
  n := gen_random_uuid();
  INSERT INTO students SELECT * FROM jsonb_populate_record(null::students, (SELECT to_jsonb(s) FROM students s WHERE s.id=k)
     || jsonb_build_object('id', n, 'student_number', 'STUTESTX1', 'first_name', 'ZZTESTY', 'date_of_birth', '2001-02-03',
                           'branch_id', 'yishun', 'email', 'zz-other@example.com', 'phone', '+6590000001'));
  INSERT INTO grading_registrations SELECT * FROM jsonb_populate_record(null::grading_registrations, (SELECT to_jsonb(g) FROM grading_registrations g WHERE g.id=kreg)
     || jsonb_build_object('id', gen_random_uuid(), 'student_id', n, 'result', null, 'invoice_item_id', null, 'fee_override', true, 'notes', 'dropnote'));
  INSERT INTO student_memberships(student_id, membership_year, tier, branch_id, private_lessons_total, private_lessons_used) VALUES (n, 2027, 'silver', 'yishun', 2, 1);
  INSERT INTO student_memberships(student_id, membership_year, tier, branch_id) VALUES (k, 2027, 'basic', 'yishun') ON CONFLICT DO NOTHING;
  INSERT INTO student_branches(student_id, branch_id, added_by) VALUES (n, 'balmoral', 'test');
  INSERT INTO bank_payer_aliases(payer_name, student_id, created_by) VALUES ('ZZ TEST PAYER', n, 'test');
  INSERT INTO student_progress_cards(student_id, term_calendar_id, report_date, ratings) VALUES (n, v_term, current_date, '{}'::jsonb);
  INSERT INTO student_grading_history(student_id, belt_to, grading_date, result) VALUES (n, 'White', '2020-01-01', 'pass');

  out := out || E'\npreview ' || _merge_preview(k, ARRAY[n])::text;
  BEGIN PERFORM public_request_student_merge(k, ARRAY[n], 'test', '{"overrides":{"first_name":"SOMEONE ELSE"}}'::jsonb);
    out := out || E'\nFAIL: a name not on any record was accepted';
  EXCEPTION WHEN OTHERS THEN out := out || E'\nok refused: ' || SQLERRM; END;
  id1 := public_request_student_merge(k, ARRAY[n], 'test', '{"source":"manual","overrides":{"date_of_birth":"2001-02-03","phone":"+6590000001"}}'::jsonb);
  BEGIN PERFORM public_request_student_merge(k, ARRAY[n], 'test', '{}'::jsonb);
    out := out || E'\nFAIL: a second request for the same records was accepted';
  EXCEPTION WHEN OTHERS THEN out := out || E'\nok refused: ' || SQLERRM; END;
  v := approve_student_merge_request(id1, (SELECT employee_email FROM superadmin_users WHERE is_active LIMIT 1));
  out := out || E'\nresult ' || v::text;
  SELECT format('dob=%s phone=%s alt=%s | regs_in_term=%s result=%s fee_override=%s | history=%s | memberships=%s | extra=%s | payer=%s cards=%s | removed_left=%s',
    s.date_of_birth, s.phone, s.alt_phones,
    (SELECT count(*) FROM grading_registrations g WHERE g.student_id=s.id AND g.term_id=v_term),
    (SELECT result FROM grading_registrations WHERE id=kreg), (SELECT fee_override FROM grading_registrations WHERE id=kreg),
    (SELECT count(*) FROM student_grading_history h WHERE h.student_id=s.id),
    (SELECT string_agg(membership_year||':'||tier, ',' ORDER BY membership_year) FROM student_memberships m WHERE m.student_id=s.id),
    (SELECT string_agg(branch_id,',') FROM student_branches WHERE student_id=s.id),
    (SELECT count(*) FROM bank_payer_aliases WHERE student_id=s.id AND payer_name='ZZ TEST PAYER'),
    (SELECT count(*) FROM student_progress_cards WHERE student_id=s.id AND term_calendar_id=v_term),
    (SELECT count(*) FROM students WHERE id=n)) INTO t FROM students s WHERE s.id=k;
  RAISE EXCEPTION 'ROLLBACK_OK %', out || E'\nkept ' || t;
END $$;
