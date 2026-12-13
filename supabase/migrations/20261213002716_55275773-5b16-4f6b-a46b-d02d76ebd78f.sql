CREATE OR REPLACE FUNCTION public._membership_adj_revert(p_adj uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE a record; v_by text; v_st text;
BEGIN
  SELECT * INTO a FROM hello_membership_adjustments WHERE id = p_adj FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  -- Early-discount changes were snapshotted after the membership was added, so undo them first.
  PERFORM _prepay_revert(h.id) FROM hello_prepay_adjustments h WHERE h.invoice_id = a.invoice_id
    AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = h.invoice_id AND p.created_at >= h.created_at);
  SELECT created_by, status INTO v_by, v_st FROM invoices WHERE id = a.invoice_id;
  IF v_by = 'public_hello_chat_membership'
     AND NOT EXISTS (SELECT 1 FROM invoice_items WHERE invoice_id = a.invoice_id AND id <> a.item_id)
     AND NOT EXISTS (SELECT 1 FROM payments WHERE invoice_id = a.invoice_id) THEN
    -- Membership-only invoice made for a part-paid invoice: remove it whole.
    DELETE FROM hello_membership_adjustments WHERE id = p_adj;
    PERFORM _delete_invoice_with_refund(a.invoice_id, 'public_hello_chat_membership', NULL, false);
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM invoice_items WHERE id = a.item_id) THEN
    DELETE FROM invoice_items WHERE id = a.item_id;
    UPDATE invoices SET subtotal = round(coalesce(subtotal,0) - (a.amount - a.tax), 2),
      tax_amount = round(coalesce(tax_amount,0) - a.tax, 2),
      total_amount = round(coalesce(total_amount,0) - a.amount, 2), updated_at = now()
    WHERE id = a.invoice_id;
    PERFORM recalc_invoice_from_payments(a.invoice_id);
    -- A draft stays a draft when nothing was paid.
    UPDATE invoices SET status = v_st WHERE id = a.invoice_id AND v_st = 'draft'
      AND NOT EXISTS (SELECT 1 FROM payments WHERE invoice_id = a.invoice_id AND coalesce(verification_status,'pending') <> 'rejected');
  END IF;
  DELETE FROM hello_membership_adjustments WHERE id = p_adj;
END $function$;

DO $mig$
DECLARE d text; n text; a text := 'PERFORM recalc_invoice_from_payments(v_inv.id);';
BEGIN
  d := pg_get_functiondef('public.hello_add_membership_to_invoice(uuid,uuid,uuid,text)'::regprocedure);
  IF (length(d) - length(replace(d, a, ''))) / length(a) <> 1 THEN RAISE EXCEPTION 'anchor not unique'; END IF;
  n := replace(d, a, a || $b$
  -- A draft stays a draft while the family decides; paying it moves it on as usual.
  UPDATE invoices SET status = v_inv.status WHERE id = v_inv.id AND v_inv.status = 'draft';$b$);
  EXECUTE n;
END $mig$;