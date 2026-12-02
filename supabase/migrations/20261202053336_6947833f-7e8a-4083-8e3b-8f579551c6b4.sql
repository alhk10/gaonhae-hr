CREATE OR REPLACE FUNCTION public.hello_paid_pending_foundation(p_session_id uuid, p_student_id uuid)
RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_branch text;
BEGIN
  SELECT branch_id INTO v_branch FROM students WHERE id = p_student_id;
  PERFORM public._validate_public_chat_session(p_session_id, p_student_id, v_branch);
  RETURN coalesce((SELECT array_agg(DISTINCT r.current_belt) FROM grading_registrations r
    JOIN invoice_items ii ON ii.id = r.invoice_item_id JOIN invoices i ON i.id = ii.invoice_id
    WHERE r.student_id = p_student_id AND r.result IS NULL AND r.current_belt ILIKE 'Foundation %'
      AND lower(coalesce(i.status,'')) IN ('paid','verified')), '{}');
END $$;
GRANT EXECUTE ON FUNCTION public.hello_paid_pending_foundation(uuid, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public._hello_link_grading_item(p_item_id uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE it record; v_student uuid; v_branch text; v_slot record; v_term uuid; v_from text; v_to text; v_reg record;
BEGIN
  SELECT ii.*, i.student_id AS inv_student INTO it FROM invoice_items ii JOIN invoices i ON i.id=ii.invoice_id WHERE ii.id=p_item_id;
  IF it.id IS NULL OR nullif(it.metadata->>'grading_slot_id','') IS NULL OR it.inv_student IS NULL THEN RETURN 'skip'; END IF;
  IF EXISTS (SELECT 1 FROM grading_registrations WHERE invoice_item_id=p_item_id) THEN RETURN 'already'; END IF;
  v_student := it.inv_student;
  SELECT * INTO v_slot FROM grading_slots WHERE id=(it.metadata->>'grading_slot_id')::uuid;
  IF v_slot.id IS NULL THEN RETURN 'noslot'; END IF;
  SELECT branch_id::text INTO v_branch FROM students WHERE id=v_student;
  SELECT id INTO v_term FROM term_calendars WHERE branch_id::text=v_branch AND v_slot.grading_date BETWEEN start_date AND end_date ORDER BY start_date DESC LIMIT 1;
  IF position('>>' in it.description)>0 THEN
    v_from := btrim(split_part(it.description,'>>',1)); v_to := btrim(split_part(it.description,'>>',2));
  END IF;
  SELECT * INTO v_reg FROM grading_registrations r WHERE r.student_id=v_student AND r.invoice_item_id IS NULL
    AND (r.grading_slot_id=v_slot.id OR (v_term IS NOT NULL AND r.term_id=v_term))
    AND r.result IS NULL
    AND (v_from IS NULL OR v_from NOT ILIKE 'Foundation %' OR r.current_belt IS NULL OR r.current_belt = v_from)
    ORDER BY (r.grading_slot_id=v_slot.id) DESC NULLS LAST, r.created_at DESC LIMIT 1;
  IF v_reg.id IS NOT NULL THEN
    UPDATE grading_registrations SET grading_slot_id=v_slot.id, invoice_item_id=p_item_id,
      current_belt=coalesce(v_from,current_belt), target_belt=coalesce(v_to,target_belt),
      term_id=coalesce(term_id,v_term), branch_id=coalesce(branch_id,v_branch)
    WHERE id=v_reg.id;
    RETURN 'linked';
  END IF;
  -- Foundation exception: a different Foundation step in the same slot is allowed; same step is still a conflict.
  IF EXISTS (SELECT 1 FROM grading_registrations r JOIN invoice_items x ON x.id=r.invoice_item_id JOIN invoices xi ON xi.id=x.invoice_id
     WHERE r.student_id=v_student AND r.grading_slot_id=v_slot.id AND lower(coalesce(xi.status,'')) NOT IN ('cancelled','void')
       AND NOT (v_from ILIKE 'Foundation %' AND r.current_belt ILIKE 'Foundation %' AND r.current_belt IS DISTINCT FROM v_from)) THEN
    RETURN 'conflict';
  END IF;
  INSERT INTO grading_registrations(student_id, grading_slot_id, invoice_item_id, current_belt, target_belt, term_id, branch_id, created_by)
  VALUES (v_student, v_slot.id, p_item_id, v_from, v_to, v_term, v_branch, 'public_hello_chat');
  RETURN 'created';
END $function$;
REVOKE EXECUTE ON FUNCTION public._hello_link_grading_item(uuid) FROM PUBLIC, anon, authenticated;