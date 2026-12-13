CREATE OR REPLACE FUNCTION public._line_refund_gross(p_unit numeric, p_qty numeric, p_rate numeric, p_tax numeric, p_total numeric, p_cust numeric, p_disc numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE d numeric := least(0, coalesce(p_disc,0)); lst numeric := round(coalesce(p_unit,0)*coalesce(p_qty,1),2); b numeric; n numeric;
BEGIN
  IF p_rate > 0 AND p_rate < 1 THEN
    b := round(p_total - coalesce(p_tax,0),2);
    n := CASE WHEN abs(b-lst) < 0.05 AND d < 0 THEN greatest(0,b+d) ELSE b END;
    RETURN CASE WHEN abs(n-b) < 0.005 THEN round(p_total,2) ELSE round(n*(1+p_rate),2) END;
  END IF;
  -- A discount is taken off once: either the linked Discount rows or the saved
  -- customer line total (which may already be net of those rows), whichever is lower.
  b := p_total + d;
  IF p_cust IS NOT NULL AND p_cust < b THEN b := p_cust; END IF;
  RETURN round(greatest(0,b) + coalesce(p_tax,0),2);
END $function$;

DO $$
DECLARE d text; a text := '  RETURN v_amt;';
BEGIN
  SELECT pg_get_functiondef('public._refund_line_item(uuid,text,integer,text)'::regprocedure) INTO d;
  IF position('_membership_sync' in d) = 0 THEN
    IF position(a in d) = 0 THEN RAISE EXCEPTION 'anchor missing in _refund_line_item'; END IF;
    d := replace(d, a, '  IF EXISTS (SELECT 1 FROM products mp WHERE mp.id = it.product_id AND mp.metadata ? ''membership_tier'') THEN
    PERFORM public._membership_sync(inv.student_id);
  END IF;
' || a);
    EXECUTE d;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public._refund_line_items(p_ids jsonb, p_quantities jsonb, p_reason text, p_actor text, p_strict boolean)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v record; v_total numeric := 0; v_seen int := 0; v_done int := 0;
BEGIN
  FOR v IN
    SELECT x.id, x.metadata->>'discount_for_item' AS parent
    FROM jsonb_array_elements_text(coalesce(p_ids,'[]'::jsonb)) WITH ORDINALITY e(val, ord)
    JOIN invoice_items x ON x.id::text = e.val
    ORDER BY (x.metadata->>'discount_for_item' IS NOT NULL), e.ord
  LOOP
    v_seen := v_seen + 1;
    IF v.parent IS NOT NULL THEN
      -- Discount rows follow their class line; they are never refunded by themselves.
      IF (p_ids ? v.parent)
         OR EXISTS (SELECT 1 FROM invoice_items c WHERE c.id = v.id AND c.metadata->>'refunded' = 'true')
         OR EXISTS (SELECT 1 FROM invoice_items c WHERE c.id::text = v.parent AND c.metadata->>'refunded' = 'true') THEN
        CONTINUE;
      END IF;
      RAISE EXCEPTION 'A discount line cannot be refunded on its own. Refund the class line it belongs to; its discounts are refunded with it.';
    END IF;
    IF EXISTS (SELECT 1 FROM invoice_items c WHERE c.id = v.id
               AND (c.metadata->>'refunded' = 'true'
                    OR coalesce((c.metadata->>'refunded_quantity')::int,0) >= greatest(1, coalesce(c.quantity,1)::int))) THEN
      CONTINUE;
    END IF;
    v_total := v_total + public._refund_line_item(v.id, p_reason, NULLIF(p_quantities->>v.id::text,'')::int, p_actor);
    v_done := v_done + 1;
  END LOOP;
  IF v_seen = 0 THEN RAISE EXCEPTION 'The lines in this refund no longer exist on the invoice'; END IF;
  IF p_strict AND v_done = 0 THEN RAISE EXCEPTION 'This item has already been refunded'; END IF;
  RETURN v_total;
END $function$;
REVOKE ALL ON FUNCTION public._refund_line_items(jsonb, jsonb, text, text, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_invoice_item_refund_decide(p_password text, p_id uuid, p_approve boolean, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; v_total numeric := 0;
BEGIN
  PERFORM _access_require_all(p_password);
  SELECT * INTO r FROM invoice_action_requests WHERE id=p_id AND action_type='item_refund' AND status='pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found or already decided'; END IF;
  IF p_approve THEN
    v_total := public._refund_line_items(
      CASE WHEN jsonb_array_length(coalesce(r.request_data->'item_ids','[]'::jsonb))>0 THEN r.request_data->'item_ids'
           ELSE jsonb_build_array(r.request_data->>'item_id') END,
      r.request_data->'quantities', coalesce(r.request_data->>'reason','Approved refund'), 'access (all branches)', false);
    UPDATE invoice_action_requests SET status='approved', reviewed_at=now() WHERE id=p_id;
  ELSE
    UPDATE invoice_action_requests SET status='rejected', reviewed_at=now(), rejection_reason=p_reason WHERE id=p_id;
  END IF;
  RETURN jsonb_build_object('refunded', v_total);
END $function$;

CREATE OR REPLACE FUNCTION public.admin_refund_line_items(p_item_ids uuid[], p_reason text, p_quantities jsonb DEFAULT NULL::jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_who text := auth.jwt()->>'email';
BEGIN
  IF NOT public.is_superadmin(v_who) THEN RAISE EXCEPTION 'Only superadmin can refund invoice lines directly'; END IF;
  IF p_item_ids IS NULL OR array_length(p_item_ids,1) IS NULL THEN RAISE EXCEPTION 'No items selected'; END IF;
  RETURN public._refund_line_items(to_jsonb(p_item_ids), p_quantities, coalesce(nullif(btrim(p_reason),''),'Refund'), v_who, true);
END $function$;
REVOKE ALL ON FUNCTION public.admin_refund_line_items(uuid[], text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_refund_line_items(uuid[], text, jsonb) TO authenticated, service_role;

DO $$
DECLARE d text; a text := '  -- Validate requested quantities against remaining refundable quantity';
BEGIN
  SELECT pg_get_functiondef('public.submit_public_refund_request(uuid,uuid[],text,text,jsonb)'::regprocedure) INTO d;
  IF position('discount_for_item' in d) = 0 THEN
    IF position(a in d) = 0 THEN RAISE EXCEPTION 'anchor missing in submit_public_refund_request'; END IF;
    d := replace(d, a, '  -- Discount rows follow their class line and are never requested by themselves
  p_item_ids := ARRAY(SELECT u.id FROM unnest(p_item_ids) WITH ORDINALITY u(id, ord)
                      JOIN public.invoice_items it ON it.id = u.id AND it.invoice_id = p_invoice_id
                      WHERE it.metadata->>''discount_for_item'' IS NULL ORDER BY u.ord);
  IF array_length(p_item_ids, 1) IS NULL THEN
    RAISE EXCEPTION ''Select the class line instead. Its discounts are refunded with it.'';
  END IF;

' || a);
    EXECUTE d;
  END IF;
END $$;