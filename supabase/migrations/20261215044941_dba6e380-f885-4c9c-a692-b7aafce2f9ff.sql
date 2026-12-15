DO $$
DECLARE a text; b text; b_bal numeric; c text; c_bal numeric; d jsonb; e jsonb;
  v0407 uuid; v0203 uuid := '8893c49c-59ff-48ef-ad0b-9ecbff336c4f';
BEGIN
  SELECT id INTO v0407 FROM invoices WHERE invoice_number = 'INV-202612-0407';
  BEGIN
    PERFORM admin_verify_school_fees_submission(v0407, 'trial');
    SELECT status INTO a FROM invoices WHERE id = v0407;
    UPDATE invoices SET status = 'verified' WHERE id = v0203;
    SELECT status, balance_due INTO b, b_bal FROM invoices WHERE id = v0203;
    INSERT INTO payments (invoice_id, amount, payment_method, payment_date, payment_number, verification_status, is_verified, created_by)
      VALUES (v0203, 18, 'cash', current_date, 'PAY-TRIAL-' || substr(md5(random()::text),1,8), 'verified', true, 'trial');
    SELECT status, balance_due INTO c, c_bal FROM invoices WHERE id = v0203;
    RAISE EXCEPTION 'undo trial';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'undo trial' THEN RAISE; END IF;
  END;
  d := _edit_item_metadata('{"discount_type":"amount","discount_value":26.52,"metadata":{"term_id":"t","line_discount":{"type":"amount","value":10}}}'::jsonb);
  e := _edit_item_metadata('{"discount_type":"percentage","discount_value":0,"metadata":{"line_discount":{"type":"amount","value":10}}}'::jsonb);
  IF a <> 'partially_paid' THEN RAISE EXCEPTION 'verify with balance gave %', a; END IF;
  IF b <> 'partially_paid' OR b_bal <> 18 THEN RAISE EXCEPTION 'direct verified gave % %', b, b_bal; END IF;
  IF c <> 'verified' OR c_bal <> 0 THEN RAISE EXCEPTION 'full payment gave % %', c, c_bal; END IF;
  IF d->'line_discount'->>'value' <> '26.52' OR d->>'term_id' <> 't' THEN RAISE EXCEPTION 'note %', d; END IF;
  IF e IS NOT NULL THEN RAISE EXCEPTION 'empty note %', e; END IF;
  IF (SELECT status FROM invoices WHERE id = v0203) <> 'partially_paid' THEN RAISE EXCEPTION 'trial not undone'; END IF;
END $$;