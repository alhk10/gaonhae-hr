CREATE OR REPLACE FUNCTION public._early_base(p_branch_id text) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM branches WHERE id::text=p_branch_id AND name ILIKE '%yishun%') THEN 5::numeric ELSE 10::numeric END $$;
CREATE OR REPLACE FUNCTION public._is_2027_t1(p_start date) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p_start >= DATE '2027-01-01' AND p_start < DATE '2027-02-01' $$;
DO $do$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public._hello_allowed_discounts'::regproc);
  d := replace(d, $$    early := 10;
    IF extract(year FROM t.start_date) = 2027 AND v_today <= DATE '2026-12-31' THEN early := 20; END IF;$$,
   $$    early := _early_base((SELECT branch_id::text FROM students WHERE id = p_student_id));
    IF _is_2027_t1(t.start_date) AND v_today <= DATE '2026-12-31' THEN early := early + 10; END IF;$$);
  IF position('_early_base' in d) = 0 THEN RAISE EXCEPTION 'allowed not patched'; END IF;
  EXECUTE d;

  d := pg_get_functiondef('public._split_line_discounts'::regproc);
  d := replace(d, $$  IF v_e > 10 AND v_ep2 IS NOT NULL THEN
    BEGIN SELECT start_date INTO v_tstart FROM term_calendars WHERE id = nullif(v_md->>'term_id','')::uuid; EXCEPTION WHEN others THEN v_tstart := NULL; END;
    IF extract(year FROM v_tstart) = 2027 THEN v_e2 := v_e - 10; v_e := 10; END IF;
  END IF;$$,
  $$  IF v_e > 0 AND v_ep2 IS NOT NULL THEN
    BEGIN SELECT start_date INTO v_tstart FROM term_calendars WHERE id = nullif(v_md->>'term_id','')::uuid; EXCEPTION WHEN others THEN v_tstart := NULL; END;
    IF _is_2027_t1(v_tstart) AND v_e > _early_base((SELECT branch_id::text FROM invoices WHERE id = NEW.invoice_id)) THEN
      v_e2 := least(10, v_e - _early_base((SELECT branch_id::text FROM invoices WHERE id = NEW.invoice_id))); v_e := v_e - v_e2;
    END IF;
  END IF;$$);
  IF position('_is_2027_t1' in d) = 0 THEN RAISE EXCEPTION 'split not patched'; END IF;
  EXECUTE d;

  d := pg_get_functiondef('public.hello_apply_prepay_discount'::regproc);
  d := replace(d, $$VALUES (inv.id, v_ep, 'Early Payment Discount', 1, -10, 0, 0, -10,$$,
                  $$VALUES (inv.id, v_ep, 'Early Payment Discount', 1, -_early_base(inv.branch_id::text), 0, 0, -_early_base(inv.branch_id::text),$$);
  d := replace(d, $$v_added := v_added || v_id; v_delta := v_delta + 10;
        IF v_ep2 IS NOT NULL AND extract(year FROM t.start_date) = 2027 AND$$,
                  $$v_added := v_added || v_id; v_delta := v_delta + _early_base(inv.branch_id::text);
        IF v_ep2 IS NOT NULL AND _is_2027_t1(t.start_date) AND$$);
  IF position('_is_2027_t1' in d) = 0 OR position('-_early_base' in d) = 0 THEN RAISE EXCEPTION 'prepay not patched'; END IF;
  EXECUTE d;
END $do$;