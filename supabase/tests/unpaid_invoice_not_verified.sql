-- Trial (always rolled back by the final RAISE): an unpaid staff-invoice order cannot be verified,
-- and it follows its invoice once a payment is recorded and verified.
-- Replace the reference number with a pending staff-invoice order on an unpaid invoice.
DO $$
DECLARE g public.guards_purchases%ROWTYPE; out text := ''; x text;
BEGIN
  SELECT * INTO g FROM guards_purchases WHERE payment_method = 'invoice' AND sale_status = 'pending_verification'
     AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = guards_purchases.invoice_id) LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'TRIAL no unpaid staff-invoice order to test'; END IF;
  BEGIN PERFORM public_set_guards_status(g.id, 'verified'); out := out || 'rpc ALLOWED (bad); ';
  EXCEPTION WHEN OTHERS THEN out := out || 'rpc refused: ' || SQLERRM || '; '; END;
  BEGIN UPDATE guards_purchases SET sale_status = 'verified' WHERE id = g.id; out := out || 'direct ALLOWED (bad); ';
  EXCEPTION WHEN OTHERS THEN out := out || 'direct refused; '; END;
  BEGIN PERFORM admin_verify_school_fees_submission(g.invoice_id, 'test'); out := out || 'invoice ALLOWED (bad); ';
  EXCEPTION WHEN OTHERS THEN out := out || 'invoice refused; '; END;
  INSERT INTO payments (invoice_id, payment_number, amount, payment_date, payment_method, notes)
    SELECT id, '', total_amount, current_date, 'paynow', 'trial' FROM invoices WHERE id = g.invoice_id;
  SELECT sale_status INTO x FROM guards_purchases WHERE id = g.id; out := out || 'paid, payment pending: ' || x || '; ';
  PERFORM public_set_guards_status(g.id, 'verified');
  SELECT gp.sale_status || '/' || i.status INTO x FROM guards_purchases gp JOIN invoices i ON i.id = gp.invoice_id WHERE gp.id = g.id;
  out := out || 'after verify: ' || x || ' (expect verified/verified)';
  RAISE EXCEPTION 'TRIAL %', out;
END $$;
