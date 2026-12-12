
CREATE OR REPLACE FUNCTION public._grading_resolve_slot(p_item_id uuid)
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE it record; v_slot uuid; v_from text; v_age int; v_n int; v_date date;
BEGIN
  SELECT ii.id, ii.invoice_id, ii.description, ii.metadata, i.student_id, i.issue_date::date AS issue_date,
         s.branch_id::text AS branch_id, s.date_of_birth
    INTO it FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
    LEFT JOIN students s ON s.id = i.student_id WHERE ii.id = p_item_id;
  IF it.id IS NULL THEN RETURN NULL; END IF;
  v_slot := nullif(it.metadata->>'grading_slot_id','')::uuid;
  IF v_slot IS NOT NULL AND EXISTS (SELECT 1 FROM grading_slots WHERE id = v_slot) THEN RETURN v_slot; END IF;
  v_slot := NULL;
  IF it.student_id IS NULL THEN RETURN NULL; END IF;
  -- 1. paid together with another grading invoice of the same student
  SELECT r.grading_slot_id INTO v_slot
    FROM grading_registrations r JOIN invoice_items x ON x.id = r.invoice_item_id JOIN invoices xi ON xi.id = x.invoice_id
   WHERE r.student_id = it.student_id AND r.grading_slot_id IS NOT NULL
     AND lower(coalesce(xi.status,'')) NOT IN ('cancelled','void')
     AND abs(xi.issue_date::date - it.issue_date) <= 7
   ORDER BY (xi.id = it.invoice_id) DESC, abs(xi.issue_date::date - it.issue_date), r.created_at DESC LIMIT 1;
  IF v_slot IS NOT NULL THEN RETURN v_slot; END IF;
  -- 2. the only matching slot on the earliest matching date
  IF position('>>' in coalesce(it.description,'')) > 0 THEN
    v_from := lower(btrim(split_part(it.description,'>>',1)));
    v_age := CASE WHEN it.date_of_birth IS NOT NULL THEN extract(year FROM age(current_date, it.date_of_birth))::int END;
    SELECT min(gs.grading_date) INTO v_date FROM grading_slots gs
     WHERE coalesce(gs.is_hidden,false) = false AND coalesce(gs.slot_kind,'regular') = 'regular'
       AND gs.grading_date >= it.issue_date AND gs.grading_date <= it.issue_date + 90
       AND EXISTS (SELECT 1 FROM unnest(gs.belt_levels) b WHERE lower(btrim(b)) = v_from)
       AND (gs.branch_id::text = it.branch_id OR it.branch_id = ANY(coalesce(gs.available_branch_ids, '{}')))
       AND (gs.min_age IS NULL OR v_age IS NULL OR v_age >= gs.min_age)
       AND (gs.max_age IS NULL OR v_age IS NULL OR v_age <= gs.max_age);
    IF v_date IS NOT NULL THEN
      SELECT count(*), (array_agg(gs.id))[1] INTO v_n, v_slot FROM grading_slots gs
       WHERE coalesce(gs.is_hidden,false) = false AND coalesce(gs.slot_kind,'regular') = 'regular'
         AND gs.grading_date = v_date
         AND EXISTS (SELECT 1 FROM unnest(gs.belt_levels) b WHERE lower(btrim(b)) = v_from)
         AND (gs.branch_id::text = it.branch_id OR it.branch_id = ANY(coalesce(gs.available_branch_ids, '{}')))
         AND (gs.min_age IS NULL OR v_age IS NULL OR v_age >= gs.min_age)
         AND (gs.max_age IS NULL OR v_age IS NULL OR v_age <= gs.max_age);
      IF v_n = 1 THEN RETURN v_slot; END IF;
      v_slot := NULL;
    END IF;
  END IF;
  -- 3. the student's next upcoming entry
  SELECT r.grading_slot_id INTO v_slot
    FROM grading_registrations r JOIN grading_slots gs ON gs.id = r.grading_slot_id
    LEFT JOIN invoice_items x ON x.id = r.invoice_item_id LEFT JOIN invoices xi ON xi.id = x.invoice_id
   WHERE r.student_id = it.student_id AND r.result IS NULL
     AND gs.grading_date >= it.issue_date AND gs.grading_date <= it.issue_date + 60
     AND (v_date IS NULL OR gs.grading_date = v_date)
     AND lower(coalesce(xi.status,'')) NOT IN ('cancelled','void')
   ORDER BY gs.grading_date LIMIT 1;
  RETURN v_slot;
END $function$;

DO $repair$
DECLARE l record; v_res text;
BEGIN
  FOR l IN
    SELECT ii.id, ii.invoice_id, ii.description
    FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id JOIN products p ON p.id = ii.product_id
    WHERE p.category_id = '31514844-78dc-43f2-bf07-41d124d175e2' AND i.status <> 'cancelled'
      AND coalesce(ii.metadata->>'refunded','false') <> 'true' AND i.issue_date::date < DATE '2026-11-01'
      AND NOT EXISTS (SELECT 1 FROM grading_registrations r WHERE r.invoice_item_id = ii.id)
      AND EXISTS (SELECT 1 FROM grading_slots gs WHERE gs.id = public._grading_resolve_slot(ii.id) AND gs.grading_date >= CURRENT_DATE)
    ORDER BY ii.created_at
  LOOP
    BEGIN v_res := public._hello_link_grading_item(l.id);
    EXCEPTION WHEN OTHERS THEN v_res := 'error: ' || SQLERRM; END;
    INSERT INTO invoice_change_logs (invoice_id, action, field_name, new_value, changes, changed_by)
    VALUES (l.invoice_id, 'grading_link_repair', 'grading_entry', v_res,
      jsonb_build_object('item_id', l.id, 'description', l.description, 'reason', 'Grading line was not joined to a grading entry; invoice totals unchanged'), 'system');
  END LOOP;
END $repair$;
