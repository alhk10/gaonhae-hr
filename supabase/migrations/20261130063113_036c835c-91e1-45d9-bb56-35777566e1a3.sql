CREATE OR REPLACE FUNCTION public._hello_link_grading_item(p_item_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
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
  -- prefer existing unlinked registration for this term (or same slot)
  SELECT * INTO v_reg FROM grading_registrations r WHERE r.student_id=v_student AND r.invoice_item_id IS NULL
    AND (r.grading_slot_id=v_slot.id OR (v_term IS NOT NULL AND r.term_id=v_term))
    AND r.result IS NULL ORDER BY (r.grading_slot_id=v_slot.id) DESC NULLS LAST, r.created_at DESC LIMIT 1;
  IF v_reg.id IS NOT NULL THEN
    UPDATE grading_registrations SET grading_slot_id=v_slot.id, invoice_item_id=p_item_id,
      current_belt=coalesce(v_from,current_belt), target_belt=coalesce(v_to,target_belt),
      term_id=coalesce(term_id,v_term), branch_id=coalesce(branch_id,v_branch)
    WHERE id=v_reg.id;
    RETURN 'linked';
  END IF;
  IF EXISTS (SELECT 1 FROM grading_registrations r JOIN invoice_items x ON x.id=r.invoice_item_id JOIN invoices xi ON xi.id=x.invoice_id
     WHERE r.student_id=v_student AND r.grading_slot_id=v_slot.id AND lower(coalesce(xi.status,'')) NOT IN ('cancelled','void')) THEN
    RETURN 'conflict';
  END IF;
  INSERT INTO grading_registrations(student_id, grading_slot_id, invoice_item_id, current_belt, target_belt, term_id, branch_id, created_by)
  VALUES (v_student, v_slot.id, p_item_id, v_from, v_to, v_term, v_branch, 'public_hello_chat');
  RETURN 'created';
END $$;
REVOKE ALL ON FUNCTION public._hello_link_grading_item(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_hello_link_grading_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF nullif(NEW.metadata->>'grading_slot_id','') IS NOT NULL THEN
    BEGIN PERFORM public._hello_link_grading_item(NEW.id);
    EXCEPTION WHEN OTHERS THEN RAISE WARNING 'grading link failed for %: %', NEW.id, SQLERRM; END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_hello_link_grading_item ON public.invoice_items;
CREATE TRIGGER zz_hello_link_grading_item AFTER INSERT OR UPDATE OF metadata ON public.invoice_items
FOR EACH ROW EXECUTE FUNCTION public.trg_hello_link_grading_item();

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT ii.id FROM invoice_items ii JOIN invoices i ON i.id=ii.invoice_id
    WHERE nullif(ii.metadata->>'grading_slot_id','') IS NOT NULL
      AND lower(coalesce(i.status,'')) NOT IN ('cancelled','void')
      AND NOT EXISTS (SELECT 1 FROM grading_registrations g WHERE g.invoice_item_id=ii.id)
    ORDER BY ii.created_at
  LOOP PERFORM public._hello_link_grading_item(r.id); END LOOP;
END $$;