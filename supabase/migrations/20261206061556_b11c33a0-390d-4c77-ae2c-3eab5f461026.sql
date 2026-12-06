CREATE OR REPLACE FUNCTION public.access_invoice_limited_edit(p_password text, p_invoice_id uuid, p_changes jsonb, p_actor text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_scope text;
  v_inv invoices%ROWTYPE;
  v_ch jsonb; v_item invoice_items%ROWTYPE; v_meta jsonb; v_new jsonb;
  v_old_size text; v_old_design text; v_size text; v_design text; v_term uuid; v_slot uuid; v_slots jsonb;
  v_t record; v_count int := 0; v_gp record; v_items jsonb; v_idx int; v_el jsonb;
BEGIN
  IF auth.uid() IS NOT NULL AND public.is_superadmin(auth.jwt()->>'email') THEN v_scope := '*';
  ELSE v_scope := _access_scope(p_password); END IF;
  IF v_scope IS NULL OR v_scope = '' THEN RAISE EXCEPTION 'Invalid password'; END IF;
  SELECT * INTO v_inv FROM invoices WHERE id = p_invoice_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_scope <> '*' AND NOT _scope_has(v_scope, v_inv.branch_id::text) AND NOT _scope_has(v_scope, COALESCE(v_inv.issued_at_branch, v_inv.branch_id)::text) THEN
    RAISE EXCEPTION 'Not your branch'; END IF;

  FOR v_ch IN SELECT * FROM jsonb_array_elements(COALESCE(p_changes, '[]'::jsonb)) LOOP
    SELECT * INTO v_item FROM invoice_items WHERE id = (v_ch->>'item_id')::uuid AND invoice_id = p_invoice_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Line not on this invoice'; END IF;
    v_meta := COALESCE(v_item.metadata, '{}'::jsonb); v_new := v_meta;
    v_old_size := COALESCE(NULLIF(v_meta->>'size',''), v_item.size_variant);
    v_old_design := COALESCE(v_meta->>'design', v_meta->>'color_variant');
    v_size := v_old_size; v_design := v_old_design;

    IF v_ch ? 'size' THEN v_size := NULLIF(v_ch->>'size',''); IF v_meta ? 'size' THEN v_new := v_new || jsonb_build_object('size', v_size); END IF; END IF;
    IF v_ch ? 'color' THEN
      v_design := NULLIF(v_ch->>'color','');
      v_new := v_new || jsonb_build_object('color_variant', v_design);
      IF v_meta ? 'design' OR EXISTS (SELECT 1 FROM limited_edition_products WHERE product_id = v_item.product_id) THEN v_new := v_new || jsonb_build_object('design', v_design); END IF;
    END IF;
    IF v_ch ? 'term_id' AND NULLIF(v_ch->>'term_id','') IS NOT NULL THEN
      v_term := (v_ch->>'term_id')::uuid;
      SELECT * INTO v_t FROM term_calendars WHERE id = v_term;
      IF NOT FOUND THEN RAISE EXCEPTION 'Term not found'; END IF;
      IF (v_meta->>'term_id') IS DISTINCT FROM v_term::text THEN
        v_new := v_new || jsonb_build_object('term_id', v_term, 'term_ids', jsonb_build_array(v_term), 'selected_class_slots', '[]'::jsonb);
        UPDATE entitlements SET valid_from = v_t.start_date, valid_to = v_t.end_date, updated_at = now(), updated_by = COALESCE(p_actor, 'access')
         WHERE source_id = v_item.id;
      END IF;
    END IF;
    IF v_ch ? 'class_slots' THEN v_new := v_new || jsonb_build_object('selected_class_slots', COALESCE(v_ch->'class_slots', '[]'::jsonb)); END IF;
    IF v_ch ? 'grading_slot_id' AND NULLIF(v_ch->>'grading_slot_id','') IS NOT NULL THEN
      v_slot := (v_ch->>'grading_slot_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM grading_slots WHERE id = v_slot) THEN RAISE EXCEPTION 'Grading slot not found'; END IF;
      v_new := v_new || jsonb_build_object('grading_slot_id', v_slot);
      UPDATE grading_registrations SET grading_slot_id = v_slot WHERE invoice_item_id = v_item.id AND grading_slot_id IS DISTINCT FROM v_slot;
    END IF;

    IF v_new = v_meta AND v_size IS NOT DISTINCT FROM v_old_size THEN CONTINUE; END IF;
    UPDATE invoice_items SET metadata = v_new,
      size_variant = CASE WHEN v_ch ? 'size' THEN v_size ELSE size_variant END, updated_at = now()
     WHERE id = v_item.id;

    -- Orders from /hello keep their own item list: update the matching line's design/size.
    IF (v_size IS DISTINCT FROM v_old_size OR v_design IS DISTINCT FROM v_old_design) THEN
      FOR v_gp IN SELECT id, items FROM guards_purchases WHERE invoice_id = p_invoice_id AND COALESCE(notes,'') <> 'Staff invoice' LOOP
        v_items := v_gp.items; v_idx := NULL;
        SELECT (o - 1)::int INTO v_idx FROM jsonb_array_elements(v_items) WITH ORDINALITY e(el, o)
         WHERE (el->>'product_id') = v_item.product_id::text
           AND COALESCE(el->>'size','') = COALESCE(v_old_size,'') AND COALESCE(el->>'design', el->>'color','') = COALESCE(v_old_design,'')
         ORDER BY o LIMIT 1;
        IF v_idx IS NOT NULL THEN
          v_el := v_items->v_idx;
          v_el := v_el || jsonb_build_object('size', v_size) || CASE WHEN v_el ? 'color' THEN jsonb_build_object('color', v_design) ELSE jsonb_build_object('design', v_design) END;
          IF (v_el->>'key') LIKE 'le:%' THEN
            v_el := v_el || jsonb_build_object('key', split_part(v_el->>'key', ':', 1) || ':' || split_part(v_el->>'key', ':', 2) || ':' || COALESCE(v_design,'') || ':' || COALESCE(v_size,''));
          END IF;
          v_items := jsonb_set(v_items, ARRAY[v_idx::text], v_el);
          UPDATE guards_purchases SET items = v_items, updated_at = now() WHERE id = v_gp.id;
        END IF;
      END LOOP;
    END IF;

    INSERT INTO invoice_change_logs (invoice_id, action, field_name, old_value, new_value, changes, changed_by_email)
    VALUES (p_invoice_id, 'details_edit', 'line ' || COALESCE(v_item.description, ''),
      jsonb_build_object('size', v_old_size, 'color', v_old_design, 'term_id', v_meta->'term_id', 'grading_slot_id', v_meta->'grading_slot_id', 'class_slots', v_meta->'selected_class_slots')::text,
      jsonb_build_object('size', v_size, 'color', v_design, 'term_id', v_new->'term_id', 'grading_slot_id', v_new->'grading_slot_id', 'class_slots', v_new->'selected_class_slots')::text,
      v_ch, COALESCE(p_actor, CASE WHEN v_scope = '*' THEN 'all-branch access' ELSE 'branch access' END));
    v_count := v_count + 1;
  END LOOP;
  UPDATE invoices SET updated_at = now() WHERE id = p_invoice_id AND v_count > 0;
  RETURN jsonb_build_object('updated', v_count);
END $$;
REVOKE ALL ON FUNCTION public.access_invoice_limited_edit(text, uuid, jsonb, text) FROM public;
GRANT EXECUTE ON FUNCTION public.access_invoice_limited_edit(text, uuid, jsonb, text) TO anon, authenticated, service_role;