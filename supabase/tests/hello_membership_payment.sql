-- Rollback-only regression check, run as the migration owner.
-- A student can buy 2027 membership before Term 1; an open invoice is reused until paid.
DO $tests$
DECLARE
  v_source uuid;
  v_student uuid := gen_random_uuid();
  v_branch text;
  v_session uuid;
  v_offer jsonb;
  v_added jsonb;
  v_invoice uuid;
  v_invoice_number text;
  v_count int;
  v_exempt_branch text;
BEGIN
  SELECT s.id, s.branch_id INTO v_source, v_branch
  FROM students s
  JOIN branches b ON b.id = s.branch_id
  WHERE lower(coalesce(b.country, '')) = 'singapore'
    AND NOT public._membership_exempt(s.id)
  ORDER BY s.created_at DESC
  LIMIT 1;
  IF v_source IS NULL THEN RAISE EXCEPTION 'No eligible Singapore source student found'; END IF;

  INSERT INTO students
  SELECT * FROM jsonb_populate_record(
    null::students,
    (SELECT to_jsonb(s) FROM students s WHERE s.id = v_source)
    || jsonb_build_object(
      'id', v_student, 'student_number', 'STUTESTMEM',
      'first_name', 'ZZTESTMEM', 'last_name', 'ROLLBACK',
      'email', 'zztestmem-rollback@example.com', 'phone', '+6590000099'
    )
  );

  INSERT INTO public_chat_sessions (first_name, last_name, date_of_birth, branch_id, matched_student_id)
  SELECT first_name, last_name, date_of_birth, branch_id, id
  FROM students WHERE id = v_student
  RETURNING id INTO v_session;

  IF public._membership_t1_invoice(v_student) IS NOT NULL THEN
    RAISE EXCEPTION 'The temporary student unexpectedly has a Term 1 invoice';
  END IF;

  v_offer := public.hello_membership_offer(v_session, v_student);
  IF (v_offer->>'needs_payment')::boolean IS NOT TRUE
     OR (v_offer->>'eligible')::boolean IS NOT TRUE
     OR jsonb_array_length(v_offer->'options') = 0 THEN
    RAISE EXCEPTION 'A new membership was not offered before Term 1: %', v_offer;
  END IF;

  IF public._membership_price(v_branch, 'basic') <> 40
     OR public._membership_price(v_branch, 'silver') <> 100
     OR public._membership_price(v_branch, 'gold') <> 150
     OR public._membership_price(v_branch, 'platinum') <> 200 THEN
    RAISE EXCEPTION 'A membership list price changed';
  END IF;

  BEGIN
    PERFORM public.hello_add_membership(v_session, v_student, 'not-a-tier');
    RAISE EXCEPTION 'An invalid tier was accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT ILIKE '%Unknown membership%' THEN RAISE; END IF;
  END;

  v_added := public.hello_add_membership(v_session, v_student, 'basic');
  v_invoice := (v_added->>'invoice_id')::uuid;
  v_invoice_number := v_added->>'invoice_number';
  IF (v_added->>'existing')::boolean IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'The first membership was marked as existing: %', v_added;
  END IF;

  SELECT count(*) INTO v_count
  FROM invoice_items ii
  JOIN products p ON p.id = ii.product_id
  WHERE ii.invoice_id = v_invoice
    AND p.metadata->>'membership_tier' = 'basic'
    AND ii.unit_price = 40 AND ii.total_amount = 40
    AND ii.tax_amount = 3.30
    AND coalesce(ii.metadata->>'gst_included', '') = 'true';
  IF v_count <> 1 THEN RAISE EXCEPTION 'Basic was not one GST-inclusive S$40 line'; END IF;
  IF EXISTS (
    SELECT 1 FROM invoices
    WHERE id = v_invoice AND (total_amount <> 40 OR balance_due <> 40 OR status <> 'unpaid')
  ) THEN RAISE EXCEPTION 'Basic invoice totals are incorrect'; END IF;

  v_added := public.hello_add_membership(v_session, v_student, 'silver');
  IF (v_added->>'invoice_id')::uuid <> v_invoice
     OR (v_added->>'existing')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'A repeated purchase did not reopen the same invoice: %', v_added;
  END IF;
  SELECT count(*) INTO v_count FROM invoices WHERE student_id = v_student;
  IF v_count <> 1 THEN RAISE EXCEPTION 'A duplicate membership invoice was created'; END IF;
  IF EXISTS (
    SELECT 1 FROM invoice_items ii JOIN products p ON p.id = ii.product_id
    WHERE ii.invoice_id = v_invoice AND p.metadata->>'membership_tier' <> 'basic'
  ) THEN RAISE EXCEPTION 'Reopening changed the chosen tier'; END IF;

  v_offer := public.hello_membership_offer(v_session, v_student);
  IF (v_offer->>'needs_payment')::boolean IS NOT TRUE
     OR (v_offer->>'eligible')::boolean IS NOT FALSE
     OR (v_offer->>'open_invoice_id')::uuid <> v_invoice
     OR (v_offer->>'open_invoice_number') <> v_invoice_number THEN
    RAISE EXCEPTION 'The open invoice state is incorrect: %', v_offer;
  END IF;

  UPDATE invoices
  SET status = 'partially_paid', amount_paid = 10, balance_due = 30
  WHERE id = v_invoice;
  v_offer := public.hello_membership_offer(v_session, v_student);
  IF (v_offer->>'needs_payment')::boolean IS NOT TRUE
     OR (v_offer->>'open_balance_due')::numeric <> 30 THEN
    RAISE EXCEPTION 'The partially paid balance was not preserved: %', v_offer;
  END IF;
  v_added := public.hello_add_membership(v_session, v_student, 'gold');
  IF (v_added->>'invoice_id')::uuid <> v_invoice OR (v_added->>'balance_due')::numeric <> 30 THEN
    RAISE EXCEPTION 'A partial invoice was not reused for its remaining balance: %', v_added;
  END IF;

  UPDATE invoices
  SET status = 'paid', amount_paid = 40, balance_due = 0
  WHERE id = v_invoice;
  v_offer := public.hello_membership_offer(v_session, v_student);
  IF (v_offer->>'needs_payment')::boolean IS NOT FALSE
     OR (v_offer->>'paid')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'A paid membership still needs payment: %', v_offer;
  END IF;
  BEGIN
    PERFORM public.hello_add_membership(v_session, v_student, 'platinum');
    RAISE EXCEPTION 'A second paid membership was accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT ILIKE '%already on record%' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM public.hello_membership_offer(gen_random_uuid(), v_student);
    RAISE EXCEPTION 'An invalid session was accepted';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT ILIKE '%Invalid chat session%' THEN RAISE; END IF;
  END;

  SELECT b.id INTO v_exempt_branch FROM branches b
  WHERE b.name ILIKE '%Carpe Diem%' ORDER BY b.name LIMIT 1;
  IF v_exempt_branch IS NOT NULL THEN
    UPDATE students SET branch_id = v_exempt_branch WHERE id = v_student;
    v_offer := public.hello_membership_offer(v_session, v_student);
    IF (v_offer->>'exempt')::boolean IS NOT TRUE
       OR (v_offer->>'needs_payment')::boolean IS NOT FALSE THEN
      RAISE EXCEPTION 'Carpe Diem was not exempt: %', v_offer;
    END IF;
    BEGIN
      PERFORM public.hello_add_membership(v_session, v_student, 'basic');
      RAISE EXCEPTION 'An exempt student was allowed to buy membership';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM NOT ILIKE '%not required%' THEN RAISE; END IF;
    END;
  END IF;

  RAISE EXCEPTION USING ERRCODE = 'ZX001', MESSAGE = 'hello_membership_payment passed; rolled back';
END $tests$;
