-- Rollback-only regression check, run as the migration owner.
-- Notifications leave out auto-verified payments that fully tally (_auto_payment_tallies);
-- anything short, unscanned, differing or duplicated stays listed.
DO $tests$
DECLARE
  a payments; s1 payments; s2 payments; c payments; cs payments; o payments;
  v_ok boolean;
BEGIN
  -- single tallied payment
  SELECT p.* INTO a FROM payments p
  WHERE p.is_verified AND p.verified_by = 'auto_scan' AND p.proof_scan_status = 'match'
    AND public._auto_payment_tallies(p)
    AND (SELECT count(*) FROM payments q WHERE q.invoice_id = p.invoice_id) = 1
  ORDER BY p.verified_at DESC LIMIT 1;
  IF a.id IS NULL THEN RAISE EXCEPTION 'No tallied single payment found'; END IF;

  UPDATE payments SET proof_scan_amount = amount - 1 WHERE id = a.id;
  SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = a.id;
  IF v_ok THEN RAISE EXCEPTION 'differing scan should stay listed'; END IF;

  UPDATE payments SET proof_scan_amount = NULL WHERE id = a.id;
  SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = a.id;
  IF v_ok THEN RAISE EXCEPTION 'missing scan should stay listed'; END IF;

  UPDATE payments SET proof_scan_amount = a.proof_scan_amount, proof_scan_status = 'duplicate' WHERE id = a.id;
  SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = a.id;
  IF v_ok THEN RAISE EXCEPTION 'duplicate status should stay listed'; END IF;

  UPDATE payments SET proof_scan_status = 'match',
    proof_scan_details = COALESCE(a.proof_scan_details, '{}'::jsonb) || jsonb_build_object('duplicate_of', 'PAY-X') WHERE id = a.id;
  SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = a.id;
  IF v_ok THEN RAISE EXCEPTION 'duplicate_of note should stay listed'; END IF;

  -- another payment using the same transfer reference
  SELECT p.* INTO o FROM payments p WHERE p.id <> a.id AND COALESCE(p.verification_status,'pending') <> 'rejected'
    AND p.invoice_id <> a.invoice_id ORDER BY p.created_at DESC LIMIT 1;
  UPDATE payments SET proof_scan_details = COALESCE(a.proof_scan_details, '{}'::jsonb) - 'duplicate_of' || jsonb_build_object('reference', 'ZZTESTREF') WHERE id = a.id;
  SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = a.id;
  IF NOT v_ok THEN RAISE EXCEPTION 'unique reference should be hidden'; END IF;
  UPDATE payments SET proof_scan_details = COALESCE(proof_scan_details, '{}'::jsonb) || jsonb_build_object('reference', 'ZZTESTREF') WHERE id = o.id;
  SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = a.id;
  IF v_ok THEN RAISE EXCEPTION 'shared reference should stay listed'; END IF;
  UPDATE payments SET proof_scan_details = o.proof_scan_details WHERE id = o.id;

  -- invoice no longer fully paid
  UPDATE invoices SET balance_due = 1 WHERE id = a.invoice_id;
  IF (SELECT round(balance_due * 100) FROM invoices WHERE id = a.invoice_id) <> 0 THEN
    SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = a.id;
    IF v_ok THEN RAISE EXCEPTION 'outstanding balance should stay listed'; END IF;
  END IF;
  UPDATE invoices SET total_amount = total_amount + 1 WHERE id = a.invoice_id;
  SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = a.id;
  IF v_ok THEN RAISE EXCEPTION 'payments not adding up to the total should stay listed'; END IF;

  -- split proof payments are judged together
  SELECT p.* INTO s1 FROM payments p
  WHERE p.is_verified AND p.verified_by = 'auto_scan' AND p.payment_method <> 'credit' AND p.invoice_id <> a.invoice_id
    AND public._auto_payment_tallies(p) AND round(p.amount * 100) < (SELECT round(i.total_amount * 100) FROM invoices i WHERE i.id = p.invoice_id)
    AND EXISTS (SELECT 1 FROM payments q WHERE q.invoice_id = p.invoice_id AND q.id <> p.id AND q.payment_method <> 'credit' AND public._auto_payment_tallies(q))
  ORDER BY p.verified_at DESC LIMIT 1;
  IF s1.id IS NULL THEN RAISE EXCEPTION 'No tallied split payment found'; END IF;
  SELECT q.* INTO s2 FROM payments q WHERE q.invoice_id = s1.invoice_id AND q.id <> s1.id AND q.payment_method <> 'credit' LIMIT 1;
  UPDATE payments SET verification_status = 'pending', is_verified = false WHERE id = s2.id;
  IF (SELECT COALESCE(verification_status, 'pending') FROM payments WHERE id = s2.id) = 'pending' THEN
    SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = s1.id;
    IF v_ok THEN RAISE EXCEPTION 'pending sibling should keep the payment listed'; END IF;
  END IF;

  -- credit beside a tallied proof payment
  SELECT p.* INTO c FROM payments p
  WHERE p.is_verified AND p.payment_method = 'credit' AND p.proof_scan_amount IS NULL
    AND p.invoice_id NOT IN (a.invoice_id, s1.invoice_id) AND public._auto_payment_tallies(p)
    AND EXISTS (SELECT 1 FROM payments q WHERE q.invoice_id = p.invoice_id AND q.id <> p.id AND q.payment_method <> 'credit')
  ORDER BY p.verified_at DESC LIMIT 1;
  IF c.id IS NULL THEN RAISE EXCEPTION 'No tallied credit payment found'; END IF;
  SELECT q.* INTO cs FROM payments q WHERE q.invoice_id = c.invoice_id AND q.id <> c.id AND q.payment_method <> 'credit' LIMIT 1;
  UPDATE payments SET proof_scan_amount = NULL WHERE id = cs.id;
  SELECT public._auto_payment_tallies(p) INTO v_ok FROM payments p WHERE p.id = c.id;
  IF v_ok THEN RAISE EXCEPTION 'credit beside an unscanned proof should stay listed'; END IF;

  RAISE EXCEPTION 'ROLLBACK_OK';
END
$tests$;
