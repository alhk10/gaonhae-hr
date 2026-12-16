-- Regression checks; run as the database test owner. All fixtures roll back.
-- A grading tagged Term 3 but held on a date inside Term 4 must count as paid for Term 3 only.
BEGIN;
DO $$
DECLARE
  r record; ta uuid; tb uuid; v_slot uuid; pw text := '__progress_report_term_test__';
  row_a jsonb; row_b jsonb; v_name text; v_res text; v_term uuid; v_no int;
BEGIN
  SELECT gr.id AS reg, gr.student_id, gr.grading_slot_id, gr.invoice_item_id, s.branch_id::text AS branch, s.date_of_birth, s.current_belt,
         upper(trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,''))) AS name
    INTO r
    FROM grading_registrations gr JOIN students s ON s.id = gr.student_id
    JOIN invoice_items ii ON ii.id = gr.invoice_item_id
    JOIN invoices i ON i.id = ii.invoice_id AND lower(i.status) IN ('paid','verified')
   WHERE lower(s.status) = 'active' AND NOT coalesce(s.is_employee,false) AND gr.grading_slot_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id AND lower(p.verification_status) = 'verified')
     AND (SELECT count(*) FROM grading_registrations g2 WHERE g2.student_id = s.id) = 1
     AND (SELECT count(*) FROM invoice_items x JOIN invoices xi ON xi.id = x.invoice_id JOIN products p ON p.id = x.product_id
           WHERE xi.student_id = s.id AND p.category_id = '31514844-78dc-43f2-bf07-41d124d175e2') = 1
     AND (SELECT count(*) FROM students s2 WHERE s2.branch_id = s.branch_id
           AND upper(trim(coalesce(s2.first_name,'')||' '||coalesce(s2.last_name,''))) = upper(trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')))) = 1
   ORDER BY gr.created_at DESC LIMIT 1;
  IF r.reg IS NULL THEN RAISE EXCEPTION 'No paid grading entry available for the fixture'; END IF;
  v_name := r.name;

  -- terms saved without a number get it from the name
  INSERT INTO term_calendars (name, branch_id, start_date, end_date, year) VALUES ('9998 Term 3', r.branch, '9998-07-08', '9998-09-23', 9998) RETURNING id, term_number INTO ta, v_no;
  IF v_no IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'Term number not filled from name (got %)', v_no; END IF;
  INSERT INTO term_calendars (name, branch_id, start_date, end_date) VALUES ('9998 Term 4', r.branch, '9998-09-30', '9998-12-16') RETURNING id INTO tb;
  IF (SELECT year FROM term_calendars WHERE id = tb) IS DISTINCT FROM 9998 THEN RAISE EXCEPTION 'Term year not filled from name'; END IF;

  INSERT INTO grading_slots SELECT (jsonb_populate_record(gs, jsonb_build_object('id', gen_random_uuid(),
      'grading_date', '9998-10-08', 'grading_year', 9998, 'grading_term', 3, 'title', 'fixture', 'is_hidden', true))).*
    FROM grading_slots gs WHERE gs.id = r.grading_slot_id;
  SELECT id INTO v_slot FROM grading_slots WHERE grading_date = '9998-10-08' AND title = 'fixture';

  INSERT INTO access_unlock_passwords (label, branch_id, password_hash, view_only)
    VALUES ('progress-test', '*', encode(extensions.digest(pw, 'sha256'), 'hex'), false);

  -- entry wrongly labelled Term 4: paid for neither term's list as Term 4
  UPDATE grading_registrations SET grading_slot_id = v_slot, term_id = tb WHERE id = r.reg;
  SELECT x INTO row_b FROM jsonb_array_elements(access_progress_report(pw, r.branch, ARRAY[tb])) x WHERE x->>'name' = v_name;
  IF row_b IS NULL THEN RAISE EXCEPTION 'Student missing from report'; END IF;
  IF row_b->>'paid_date' IS NOT NULL THEN RAISE EXCEPTION 'Term 3 grading shown as paid under Term 4 (labelled Term 4)'; END IF;
  IF (row_b->>'current_belt') IS DISTINCT FROM r.current_belt THEN RAISE EXCEPTION 'current_belt missing or wrong'; END IF;

  -- entry without a term label: counts for Term 3, not Term 4
  UPDATE grading_registrations SET term_id = NULL WHERE id = r.reg;
  SELECT x INTO row_a FROM jsonb_array_elements(access_progress_report(pw, r.branch, ARRAY[ta])) x WHERE x->>'name' = v_name;
  SELECT x INTO row_b FROM jsonb_array_elements(access_progress_report(pw, r.branch, ARRAY[tb])) x WHERE x->>'name' = v_name;
  IF row_a->>'paid_date' IS NULL THEN RAISE EXCEPTION 'Unlabelled Term 3 grading not shown under Term 3'; END IF;
  IF row_b->>'paid_date' IS NOT NULL THEN RAISE EXCEPTION 'Unlabelled Term 3 grading shown under Term 4'; END IF;

  -- entry labelled Term 3: Term 3 only
  UPDATE grading_registrations SET term_id = ta WHERE id = r.reg;
  SELECT x INTO row_a FROM jsonb_array_elements(access_progress_report(pw, r.branch, ARRAY[ta])) x WHERE x->>'name' = v_name;
  SELECT x INTO row_b FROM jsonb_array_elements(access_progress_report(pw, r.branch, ARRAY[tb])) x WHERE x->>'name' = v_name;
  IF row_a->>'paid_date' IS NULL OR (row_a->>'paid_amount')::numeric <= 0 THEN RAISE EXCEPTION 'Term 3 grading not shown under Term 3'; END IF;
  IF row_b->>'paid_date' IS NOT NULL THEN RAISE EXCEPTION 'Term 3 grading shown under Term 4'; END IF;

  -- joining a paid line labels the new entry with the slot's term, not the date's term
  DELETE FROM grading_registrations WHERE id = r.reg;
  UPDATE invoice_items SET metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('grading_slot_id', v_slot) WHERE id = r.invoice_item_id;
  v_res := _hello_link_grading_item(r.invoice_item_id);
  SELECT term_id INTO v_term FROM grading_registrations WHERE invoice_item_id = r.invoice_item_id;
  IF v_term IS DISTINCT FROM ta THEN RAISE EXCEPTION 'Joined entry labelled % (result %), expected Term 3', v_term, v_res; END IF;
END $$;
ROLLBACK;
