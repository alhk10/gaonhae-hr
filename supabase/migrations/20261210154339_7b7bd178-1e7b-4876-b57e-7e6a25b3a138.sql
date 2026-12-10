CREATE OR REPLACE FUNCTION public.access_ops_approvals(p_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'transfers', coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'product',p.name,'size_variant',t.size_variant,'quantity',t.quantity,
        'from_branch',fb.name,'to_branch',tb.name,'reason',t.reason,'requested_by',t.requested_by,'created_at',t.created_at) ORDER BY t.created_at DESC)
      FROM inventory_transfer_requests t LEFT JOIN products p ON p.id=t.product_id
      LEFT JOIN branches fb ON fb.id::text=t.from_branch_id LEFT JOIN branches tb ON tb.id::text=t.to_branch_id WHERE t.status='pending'),'[]'::jsonb),
    'merges', coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'keep_id',m.keep_id,
        'keep_name',(SELECT trim(first_name||' '||coalesce(last_name,'')) FROM students WHERE id=m.keep_id),
        'drop_names',(SELECT string_agg(trim(first_name||' '||coalesce(last_name,'')),', ') FROM students WHERE id=ANY(m.drop_ids)),
        'drop_count',coalesce(array_length(m.drop_ids,1),0),'requested_by',m.requested_by,'created_at',m.created_at) ORDER BY m.created_at DESC)
      FROM student_merge_requests m WHERE m.status='pending'),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public._stock_adjust(p_product uuid, p_loc uuid, p_delta int, p_size text, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE inventory_items SET quantity_on_hand=quantity_on_hand+p_delta, updated_at=now()
   WHERE product_id=p_product AND location_id=p_loc AND size_variant IS NOT DISTINCT FROM p_size;
  IF NOT FOUND THEN
    INSERT INTO inventory_items(product_id, location_id, quantity_on_hand, quantity_reserved, size_variant) VALUES (p_product, p_loc, p_delta, 0, p_size);
  END IF;
  INSERT INTO inventory_movements(product_id, location_id, quantity_delta, movement_type, reason, size_variant)
  VALUES (p_product, p_loc, p_delta, CASE WHEN p_delta>0 THEN 'in' ELSE 'out' END, p_reason, p_size);
END $$;
REVOKE ALL ON FUNCTION public._stock_adjust(uuid,uuid,int,text,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_transfer_decide(p_password text, p_id uuid, p_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r inventory_transfer_requests%ROWTYPE; v_from uuid; v_to uuid;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO r FROM inventory_transfer_requests WHERE id=p_id AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or already reviewed'; END IF;
  IF p_approve THEN
    SELECT id INTO v_from FROM inventory_locations WHERE branch_id::text=r.from_branch_id ORDER BY created_at LIMIT 1;
    SELECT id INTO v_to FROM inventory_locations WHERE branch_id::text=r.to_branch_id ORDER BY created_at LIMIT 1;
    IF v_from IS NULL OR v_to IS NULL THEN RAISE EXCEPTION 'Inventory locations not found for one or both branches'; END IF;
    PERFORM _stock_adjust(r.product_id, v_from, -r.quantity, r.size_variant, 'Stock transfer to '||r.to_branch_id||' (approved)');
    PERFORM _stock_adjust(r.product_id, v_to, r.quantity, r.size_variant, 'Stock transfer from '||r.from_branch_id||' (approved)');
  END IF;
  UPDATE inventory_transfer_requests SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    approved_by='access:Hp97533488', approved_at=now(), updated_at=now() WHERE id=p_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_merge_decide(p_password text, p_id uuid, p_approve boolean, p_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_actor text; v_res jsonb;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  -- Reuse the superadmin merge logic; it authorises by an active superadmin email.
  SELECT employee_email INTO v_actor FROM superadmin_users WHERE is_active ORDER BY created_at LIMIT 1;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'No active superadmin configured'; END IF;
  IF p_approve THEN v_res := to_jsonb(approve_student_merge_request(p_id, v_actor));
  ELSE PERFORM reject_student_merge_request(p_id, v_actor, p_reason); END IF;
  UPDATE student_merge_requests SET reviewed_by='access:Hp97533488' WHERE id=p_id;
  RETURN coalesce(v_res, '{}'::jsonb);
END $$;

REVOKE ALL ON FUNCTION public.access_ops_approvals(text), public.access_transfer_decide(text,uuid,boolean), public.access_merge_decide(text,uuid,boolean,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_ops_approvals(text), public.access_transfer_decide(text,uuid,boolean), public.access_merge_decide(text,uuid,boolean,text) TO anon, authenticated;