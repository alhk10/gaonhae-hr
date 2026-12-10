CREATE OR REPLACE FUNCTION public.access_ops2_approvals(p_password text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN jsonb_build_object(
    'booking_edits', coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'request_type',r.request_type,'employee',b.employee_name,'date',b.date,
        'branch',b.branch_name,'new_employee',r.new_employee_name,'new_branch',r.new_branch_name,'reason',r.reason,'requested_by',r.requested_by,'created_at',r.created_at) ORDER BY r.created_at DESC)
      FROM slot_booking_edit_requests r LEFT JOIN slot_bookings_new b ON b.id=r.booking_id WHERE r.status='pending'),'[]'::jsonb),
    'orders', coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'order_number',o.order_number,'product',p.name,'size_variant',o.size_variant,
        'quantity',o.quantity,'unit_cost',o.unit_cost,'total_cost',o.total_cost,'location',l.name,'notes',o.notes,
        'requested_by',coalesce(o.requested_by_email,o.requested_by),'created_at',o.created_at) ORDER BY o.created_at DESC)
      FROM inventory_orders o LEFT JOIN products p ON p.id=o.product_id LEFT JOIN inventory_locations l ON l.id=o.location_id WHERE o.status='pending'),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.access_booking_edit_decide(p_password text, p_id uuid, p_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r slot_booking_edit_requests%ROWTYPE;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO r FROM slot_booking_edit_requests WHERE id=p_id AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or already reviewed'; END IF;
  IF p_approve THEN
    IF r.request_type='cancel' THEN
      UPDATE slot_bookings_new SET status='cancelled', notes='Cancelled via approved edit request: '||coalesce(r.reason,'') WHERE id=r.booking_id;
    ELSIF r.request_type='swap' THEN
      UPDATE slot_bookings_new SET employee_id=r.new_employee_id, employee_name=r.new_employee_name, notes='Swapped via approved edit request: '||coalesce(r.reason,'') WHERE id=r.booking_id;
    ELSIF r.request_type='branch_change' THEN
      UPDATE slot_bookings_new SET branch_id=r.new_branch_id, branch_name=r.new_branch_name, notes='Branch changed via approved edit request: '||coalesce(r.reason,'') WHERE id=r.booking_id;
    END IF;
  END IF;
  UPDATE slot_booking_edit_requests SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewed_by='access:Hp97533488', reviewed_at=now() WHERE id=p_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_inventory_order_decide(p_password text, p_id uuid, p_approve boolean, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o inventory_orders%ROWTYPE; it inventory_items%ROWTYPE; v_qty numeric;
BEGIN
  IF _access_scope(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  SELECT * INTO o FROM inventory_orders WHERE id=p_id AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found or already processed'; END IF;
  IF NOT p_approve THEN
    UPDATE inventory_orders SET status='rejected', approved_by='access:Hp97533488', approved_at=now(),
      notes=CASE WHEN p_reason IS NOT NULL THEN 'Rejected: '||p_reason ELSE notes END, updated_at=now() WHERE id=p_id;
    RETURN;
  END IF;
  SELECT * INTO it FROM inventory_items WHERE product_id=o.product_id AND location_id=o.location_id AND size_variant IS NOT DISTINCT FROM o.size_variant LIMIT 1;
  IF FOUND THEN
    v_qty := coalesce(it.quantity_on_hand,0) + o.quantity;
    UPDATE inventory_items SET quantity_on_hand=v_qty,
      cost_per_unit = round(CASE WHEN coalesce(it.quantity_on_hand,0)=0 OR v_qty=0 THEN o.unit_cost
        ELSE (it.quantity_on_hand*coalesce(it.cost_per_unit,0) + o.quantity*o.unit_cost)/v_qty END, 2), updated_at=now()
     WHERE id=it.id;
  ELSE
    INSERT INTO inventory_items(product_id, location_id, size_variant, quantity_on_hand, quantity_reserved, cost_per_unit)
    VALUES (o.product_id, o.location_id, o.size_variant, o.quantity, 0, o.unit_cost);
  END IF;
  INSERT INTO inventory_movements(product_id, location_id, quantity_delta, movement_type, reason, size_variant, unit_cost, reference_type, reference_id)
  VALUES (o.product_id, o.location_id, o.quantity, 'purchase', 'Purchase order '||o.order_number||' approved', o.size_variant, o.unit_cost, 'inventory_order', o.id::text);
  UPDATE inventory_orders SET status='approved', approved_by='access:Hp97533488', approved_at=now(), received_at=now(), updated_at=now() WHERE id=p_id;
END $$;

REVOKE ALL ON FUNCTION public.access_ops2_approvals(text), public.access_booking_edit_decide(text,uuid,boolean), public.access_inventory_order_decide(text,uuid,boolean,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_ops2_approvals(text), public.access_booking_edit_decide(text,uuid,boolean), public.access_inventory_order_decide(text,uuid,boolean,text) TO anon, authenticated;