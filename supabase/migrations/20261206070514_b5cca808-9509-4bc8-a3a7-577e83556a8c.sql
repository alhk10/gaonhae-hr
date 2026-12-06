ALTER FUNCTION public.access_invoice_limited_edit(text,uuid,jsonb,text) RENAME TO _impl_invoice_limited_edit;
REVOKE ALL ON FUNCTION public._impl_invoice_limited_edit(text,uuid,jsonb,text) FROM public,anon,authenticated;

CREATE OR REPLACE FUNCTION public._le_line_normalize()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_le record; v_design text; v_size text; v_rate numeric;
BEGIN
 SELECT id,name INTO v_le FROM limited_edition_products WHERE product_id=NEW.product_id LIMIT 1;
 IF NOT FOUND THEN RETURN NEW; END IF;
 v_design:=NULLIF(COALESCE(NEW.metadata->>'design',NEW.metadata->>'color_variant'),'');
 v_size:=NULLIF(COALESCE(NEW.metadata->>'size',NEW.size_variant),'');
 NEW.metadata:=COALESCE(NEW.metadata,'{}'::jsonb)||jsonb_build_object('limited_edition',true)
  ||CASE WHEN v_design IS NOT NULL THEN jsonb_build_object('design',v_design,'color_variant',v_design) ELSE '{}'::jsonb END;
 NEW.description:='Limited Edition - '||v_le.name||CASE WHEN v_design IS NOT NULL OR v_size IS NOT NULL THEN ' ('||concat_ws(' / ',v_design,v_size)||')' ELSE '' END;
 -- Metadata-only edits must not recalculate the saved charge, including legacy invoices.
 IF TG_OP='UPDATE' AND NEW.product_id IS NOT DISTINCT FROM OLD.product_id AND NEW.unit_price IS NOT DISTINCT FROM OLD.unit_price
  AND NEW.quantity IS NOT DISTINCT FROM OLD.quantity AND NEW.tax_rate IS NOT DISTINCT FROM OLD.tax_rate
  AND NEW.total_amount IS NOT DISTINCT FROM OLD.total_amount AND NEW.tax_amount IS NOT DISTINCT FROM OLD.tax_amount
  AND NEW.metadata->'line_discount' IS NOT DISTINCT FROM OLD.metadata->'line_discount' THEN RETURN NEW; END IF;
 v_rate:=CASE WHEN COALESCE(NEW.tax_rate,0)>1 THEN NEW.tax_rate/100 ELSE COALESCE(NEW.tax_rate,0) END;
 IF v_rate>0 AND NEW.metadata->'line_discount' IS NULL AND COALESCE(NEW.unit_price,0)>0 THEN
  NEW.total_amount:=round(round(NEW.unit_price*(1+v_rate),2)*NEW.quantity,2);
  NEW.tax_amount:=NEW.total_amount-round(NEW.unit_price*NEW.quantity,2);
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.access_invoice_limited_edit(p_password text,p_invoice_id uuid,p_changes jsonb,p_actor text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE inv invoices%ROWTYPE; it invoice_items%ROWTYPE; prod products%ROWTYPE; le limited_edition_products%ROWTYPE;
 scope text; actor text; ch jsonb; old_lines jsonb; money jsonb; result jsonb; cat text; term term_calendars%ROWTYPE;
 student students%ROWTYPE; gs grading_slots%ROWTYPE; bt branch_timetables%ROWTYPE; slot_text text; day date; age_num numeric;
 tid uuid; old_meta jsonb; new_meta jsonb; old_term uuid; affected_terms uuid[]:='{}'; desired jsonb; line jsonb;
 old_variant text; new_variant text; move record; delta int; gp record;
BEGIN
 IF auth.uid() IS NOT NULL AND COALESCE(public.is_superadmin(auth.jwt()->>'email'),false) THEN scope:='*';actor:=auth.jwt()->>'email';
 ELSE scope:=_access_scope(p_password);actor:='branch access'; END IF;
 IF scope IS NULL OR scope='' THEN RAISE EXCEPTION 'Invalid password'; END IF;
 SELECT * INTO inv FROM invoices WHERE id=p_invoice_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
 IF scope<>'*' AND NOT _scope_has(scope,inv.branch_id) AND NOT _scope_has(scope,COALESCE(inv.issued_at_branch,inv.branch_id)) THEN RAISE EXCEPTION 'Not your branch'; END IF;
 IF inv.status IN ('cancelled','refunded','void') THEN RAISE EXCEPTION 'Cannot edit a cancelled invoice'; END IF;
 IF jsonb_typeof(p_changes) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Changes must be a list'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(p_changes))<> (SELECT count(DISTINCT x->>'item_id') FROM jsonb_array_elements(p_changes) x) THEN RAISE EXCEPTION 'Duplicate invoice lines'; END IF;
 SELECT * INTO student FROM students WHERE id=inv.student_id;
 age_num:=EXTRACT(YEAR FROM age(current_date,student.date_of_birth));
 SELECT jsonb_agg(to_jsonb(x)) INTO old_lines FROM invoice_items x WHERE invoice_id=p_invoice_id;
 money:=jsonb_build_object('subtotal',inv.subtotal,'tax',inv.tax_amount,'discount',inv.discount_amount,'total',inv.total_amount,'paid',inv.amount_paid,'balance',inv.balance_due,'status',inv.status);
 FOR ch IN SELECT * FROM jsonb_array_elements(p_changes) LOOP
  IF jsonb_typeof(ch)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(ch) k WHERE k NOT IN ('item_id','size','color','term_id','class_slots','grading_slot_id')) THEN RAISE EXCEPTION 'Only colour, size, slot and term can be edited'; END IF;
  SELECT * INTO it FROM invoice_items WHERE id=(ch->>'item_id')::uuid AND invoice_id=p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Line not on this invoice'; END IF;
  IF COALESCE((it.metadata->>'refunded')::boolean,false) THEN RAISE EXCEPTION 'Cannot edit a refunded line'; END IF;
  SELECT * INTO prod FROM products WHERE id=it.product_id;
  SELECT name INTO cat FROM product_categories WHERE id=prod.category_id;
  SELECT * INTO le FROM limited_edition_products WHERE product_id=it.product_id LIMIT 1;
  IF ch ? 'size' THEN
   IF le.id IS NOT NULL THEN
    IF NOT COALESCE((ch->>'size')=ANY(le.sizes),false) THEN RAISE EXCEPTION 'Choose an available size'; END IF;
   ELSIF NOT (COALESCE(to_jsonb(prod)->'available_sizes','[]') ? (ch->>'size') OR COALESCE(prod.available_variants->'sizes','[]') ? (ch->>'size')) THEN RAISE EXCEPTION 'Choose an available size'; END IF;
  END IF;
  IF ch ? 'color' THEN
   IF le.id IS NOT NULL THEN
    IF NOT COALESCE((ch->>'color')=ANY(le.designs),false) THEN RAISE EXCEPTION 'Choose an available colour'; END IF;
   ELSIF NOT COALESCE(prod.available_variants->'colors','[]') ? (ch->>'color') THEN RAISE EXCEPTION 'Choose an available colour'; END IF;
  END IF;
  old_meta:=COALESCE(it.metadata,'{}');
  IF ch ? 'term_id' OR ch ? 'class_slots' THEN
   IF cat IS DISTINCT FROM 'Classes' AND NOT COALESCE(prod.is_lesson,false) THEN RAISE EXCEPTION 'Only class lines have terms and class slots'; END IF;
   tid:=COALESCE(NULLIF(ch->>'term_id',''),old_meta->>'term_id',old_meta->'term_ids'->>0)::uuid;
   SELECT * INTO term FROM term_calendars WHERE id=tid;
   IF term.id IS NULL OR term.branch_id IS DISTINCT FROM inv.branch_id THEN RAISE EXCEPTION 'Choose a term for this invoice branch'; END IF;
   old_term:=COALESCE(old_meta->>'term_id',old_meta->'term_ids'->>0)::uuid;
   IF old_term IS NOT NULL THEN affected_terms:=array_append(affected_terms,old_term); END IF;
   affected_terms:=array_append(affected_terms,tid);
   IF ch ? 'class_slots' THEN
    IF jsonb_typeof(ch->'class_slots')<>'array' THEN RAISE EXCEPTION 'Class slots must be a list'; END IF;
    FOR slot_text IN SELECT jsonb_array_elements_text(ch->'class_slots') LOOP
     SELECT * INTO bt FROM branch_timetables WHERE id=split_part(slot_text,'_',1)::uuid;
     day:=split_part(slot_text,'_',2)::date;
     IF bt.id IS NULL OR bt.branch_id IS DISTINCT FROM inv.branch_id OR NOT bt.is_active OR NOT _timetable_runs_on(bt.weekday,bt.specific_dates,day) OR day NOT BETWEEN term.start_date AND term.end_date THEN RAISE EXCEPTION 'Choose a class slot in the selected term and branch'; END IF;
     IF EXISTS(SELECT 1 FROM public_holidays h JOIN branches b ON b.id=bt.branch_id WHERE h.date=day AND lower(h.country)=lower(b.country)) OR EXISTS(SELECT 1 FROM term_breaks b WHERE b.term_id=tid AND day BETWEEN b.start_date AND b.end_date) THEN RAISE EXCEPTION 'No classes during holidays or term breaks'; END IF;
     IF NOT COALESCE(bt.class_type=ANY(student.allowed_class_types),false) AND (age_num<COALESCE(bt.age_from,0) OR age_num>COALESCE(bt.age_to,150)) THEN RAISE EXCEPTION 'Class age requirement not met'; END IF;
     IF COALESCE(cardinality(prod.allowed_class_types),0)>0 AND NOT COALESCE(bt.class_type=ANY(prod.allowed_class_types),false) THEN RAISE EXCEPTION 'Class type not covered by this product'; END IF;
     IF COALESCE(cardinality(bt.belt_levels),0)>0 AND NOT COALESCE(student.current_belt=ANY(bt.belt_levels),false) THEN RAISE EXCEPTION 'Class belt requirement not met'; END IF;
     IF bt.max_capacity IS NOT NULL AND (SELECT count(*) FROM lesson_bookings WHERE timetable_id=bt.id AND lesson_date=day AND status IN ('booked','requested','attended') AND student_id<>inv.student_id)>=bt.max_capacity THEN RAISE EXCEPTION 'Class slot is full'; END IF;
    END LOOP;
   END IF;
  END IF;
  IF ch ? 'grading_slot_id' THEN
   IF cat IS DISTINCT FROM 'Grading' THEN RAISE EXCEPTION 'Only grading lines have grading slots'; END IF;
   SELECT * INTO gs FROM grading_slots WHERE id=(ch->>'grading_slot_id')::uuid;
   IF gs.id IS NULL OR (gs.branch_id IS DISTINCT FROM inv.branch_id AND NOT COALESCE(inv.branch_id=ANY(gs.available_branch_ids),false)) THEN RAISE EXCEPTION 'Choose a grading slot for this branch'; END IF;
   IF age_num<COALESCE(gs.min_age,0) OR age_num>COALESCE(gs.max_age,150) THEN RAISE EXCEPTION 'Grading age requirement not met'; END IF;
   IF COALESCE(cardinality(gs.belt_levels),0)>0 AND NOT COALESCE(student.current_belt=ANY(gs.belt_levels),false) THEN RAISE EXCEPTION 'Grading belt requirement not met'; END IF;
   IF gs.max_capacity IS NOT NULL AND (SELECT count(*) FROM grading_registrations WHERE grading_slot_id=gs.id AND invoice_item_id IS DISTINCT FROM it.id)>=gs.max_capacity THEN RAISE EXCEPTION 'Grading slot is full'; END IF;
  END IF;
 END LOOP;
 result:=_impl_invoice_limited_edit(p_password,p_invoice_id,p_changes,actor);
 -- Synchronize unmarked invoice bookings from all remaining class lines in affected terms.
 IF cardinality(affected_terms)>0 THEN
  DELETE FROM lesson_bookings WHERE invoice_id=p_invoice_id AND term_id=ANY(affected_terms) AND status IN ('booked','requested');
  FOR line IN SELECT to_jsonb(x) FROM invoice_items x WHERE invoice_id=p_invoice_id AND COALESCE(x.metadata->>'term_id',x.metadata->'term_ids'->>0)::uuid=ANY(affected_terms) LOOP
   tid:=COALESCE(line->'metadata'->>'term_id',line->'metadata'->'term_ids'->>0)::uuid;
   FOR slot_text IN SELECT jsonb_array_elements_text(COALESCE(line->'metadata'->'selected_class_slots','[]')) LOOP
    SELECT * INTO bt FROM branch_timetables WHERE id=split_part(slot_text,'_',1)::uuid;
    day:=split_part(slot_text,'_',2)::date;
    IF NOT EXISTS(SELECT 1 FROM lesson_bookings WHERE student_id=inv.student_id AND timetable_id=bt.id AND lesson_date=day AND status<>'rejected') THEN
     INSERT INTO lesson_bookings(student_id,branch_id,timetable_id,lesson_date,term_id,status,source,invoice_id,created_by)
      VALUES(inv.student_id,bt.branch_id,bt.id,day,tid,'booked','invoice',p_invoice_id,actor);
    END IF;
   END LOOP;
  END LOOP;
 END IF;
 FOR ch IN SELECT * FROM jsonb_array_elements(p_changes) LOOP
  SELECT * INTO it FROM invoice_items WHERE id=(ch->>'item_id')::uuid;
  SELECT x INTO line FROM jsonb_array_elements(old_lines) x WHERE x->>'id'=it.id::text;
  IF ch ? 'size' OR ch ? 'color' THEN
   old_variant:=concat_ws(' / ',NULLIF(COALESCE(line->'metadata'->>'color_variant',line->'metadata'->>'design'),''),NULLIF(COALESCE(line->>'size_variant',line->'metadata'->>'size'),''));
   new_variant:=concat_ws(' / ',NULLIF(COALESCE(it.metadata->>'color_variant',it.metadata->>'design'),''),NULLIF(it.size_variant,''));
   -- Move only stock already sold for this invoice; don't invent a second deduction for untracked orders.
   FOR move IN SELECT location_id,size_variant,-sum(quantity_delta) sold FROM inventory_movements
    WHERE product_id=it.product_id AND reference_id=p_invoice_id::text AND reference_type IN ('external_invoice','invoice_details')
     AND (size_variant=old_variant OR size_variant=line->>'size_variant') GROUP BY location_id,size_variant HAVING sum(quantity_delta)<0 LOOP
    delta:=LEAST(move.sold,it.quantity)::int;
    IF move.size_variant IS DISTINCT FROM new_variant THEN
     UPDATE inventory_items SET quantity_on_hand=quantity_on_hand+delta,updated_at=now(),updated_by=actor WHERE location_id=move.location_id AND product_id=it.product_id AND size_variant IS NOT DISTINCT FROM move.size_variant;
     UPDATE inventory_items SET quantity_on_hand=quantity_on_hand-delta,updated_at=now(),updated_by=actor WHERE location_id=move.location_id AND product_id=it.product_id AND size_variant=new_variant;
     IF NOT FOUND THEN INSERT INTO inventory_items(product_id,location_id,size_variant,quantity_on_hand,quantity_reserved,created_by) VALUES(it.product_id,move.location_id,new_variant,-delta,0,actor); END IF;
     INSERT INTO inventory_movements(product_id,location_id,size_variant,movement_type,quantity_delta,reference_type,reference_id,reason,created_by)
      VALUES(it.product_id,move.location_id,move.size_variant,'return',delta,'invoice_details',p_invoice_id::text,'Invoice variant changed',actor),
       (it.product_id,move.location_id,new_variant,'sell',-delta,'invoice_details',p_invoice_id::text,'Invoice variant changed',actor);
    END IF;
   END LOOP;
  END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM invoice_items x JOIN jsonb_array_elements(old_lines) old ON old->>'id'=x.id::text WHERE x.invoice_id=p_invoice_id AND
  jsonb_build_array(x.product_id,x.quantity,x.unit_price,x.tax_rate,x.tax_amount,x.total_amount) IS DISTINCT FROM jsonb_build_array(old->'product_id',old->'quantity',old->'unit_price',old->'tax_rate',old->'tax_amount',old->'total_amount')) THEN RAISE EXCEPTION 'Details edit would change invoice amounts'; END IF;
 SELECT jsonb_build_object('subtotal',subtotal,'tax',tax_amount,'discount',discount_amount,'total',total_amount,'paid',amount_paid,'balance',balance_due,'status',status) INTO desired FROM invoices WHERE id=p_invoice_id;
 IF desired IS DISTINCT FROM money THEN RAISE EXCEPTION 'Details edit would change invoice totals'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.access_invoice_limited_edit(text,uuid,jsonb,text) FROM public;
GRANT EXECUTE ON FUNCTION public.access_invoice_limited_edit(text,uuid,jsonb,text) TO anon,authenticated,service_role;
COMMENT ON FUNCTION public.access_invoice_limited_edit(text,uuid,jsonb,text) IS 'Intentionally callable by password-only staff. Server checks branch scope or authenticated superadmin role, validates the details allowlist, and rejects financial changes. Internal implementation is revoked.';