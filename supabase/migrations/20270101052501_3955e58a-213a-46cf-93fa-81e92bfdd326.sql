CREATE OR REPLACE FUNCTION public._early_payment_deadline(p_start date) RETURNS date LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT CASE WHEN public._is_2027_t1(p_start) THEN greatest(p_start,DATE '2027-01-04') ELSE p_start END $$;
REVOKE ALL ON FUNCTION public._early_payment_deadline(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._early_payment_deadline(date) TO anon,authenticated,service_role;
DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_get_functiondef('public._hello_allowed_discounts(uuid,uuid,integer,text)'::regprocedure); old:=d;
 d:=replace(d,'v_today <= t.start_date','v_today <= public._early_payment_deadline(t.start_date)');
 d:=replace(d, 'DATE ''2026-12-31''','DATE ''2027-01-04''');
 IF d=old OR position('v_today <= public._early_payment_deadline(t.start_date)' in d)=0 THEN RAISE EXCEPTION 'Discount rule patch did not match'; END IF;
 EXECUTE d;
 d:=pg_get_functiondef('public.hello_apply_prepay_discount(uuid,uuid,uuid[])'::regprocedure); old:=d;
 d:=replace(d,'v_today <= t.start_date','v_today <= public._early_payment_deadline(t.start_date)');
 d:=replace(d, 'DATE ''2026-12-31''','DATE ''2027-01-04''');
 d:=replace(d,$a$    IF EXISTS (SELECT 1 FROM payments WHERE invoice_id = inv.id AND coalesce(verification_status,'pending') <> 'rejected') THEN CONTINUE; END IF;$a$,$b$    -- Partial payments may complete a full 2027 Term 1 checkout during the exception.
    -- Other partially paid invoices retain their historical discounts and adjustment workflow.
    IF EXISTS (SELECT 1 FROM payments WHERE invoice_id = inv.id AND coalesce(verification_status,'pending') <> 'rejected')
       AND NOT ((now() AT TIME ZONE 'Asia/Singapore')::date <= DATE '2027-01-04'
          AND EXISTS (SELECT 1 FROM invoice_items x JOIN term_calendars tc ON tc.id::text=x.metadata->>'term_id'
                      WHERE x.invoice_id=inv.id AND public._is_2027_t1(tc.start_date))) THEN CONTINUE; END IF;$b$);
 d:=replace(d,$a$        IF EXISTS (SELECT 1 FROM invoice_items x WHERE x.invoice_id = inv.id AND x.metadata->>'discount_kind' IN ('early','early_2027')
                    AND (x.metadata->>'discount_for_item' = li.id::text OR x.metadata->>'discount_term_id' = li.metadata->>'term_id')) THEN CONTINUE; END IF;$a$,$b$        IF NOT EXISTS (SELECT 1 FROM invoice_items x WHERE x.invoice_id = inv.id AND x.metadata->>'discount_kind' = 'early'
                    AND (x.metadata->>'discount_for_item' = li.id::text OR x.metadata->>'discount_term_id' = li.metadata->>'term_id')) THEN$b$);
 d:=replace(d,$a$        v_added := v_added || v_id; v_delta := v_delta + _early_base(inv.branch_id::text);
        IF v_ep2 IS NOT NULL AND _is_2027_t1(t.start_date) AND v_today <= DATE '2027-01-04' THEN$a$,$b$        v_added := v_added || v_id; v_delta := v_delta + _early_base(inv.branch_id::text);
        END IF;
        IF v_ep2 IS NOT NULL AND _is_2027_t1(t.start_date) AND v_today <= DATE '2027-01-04'
           AND NOT EXISTS (SELECT 1 FROM invoice_items x WHERE x.invoice_id=inv.id AND x.metadata->>'discount_kind'='early_2027'
               AND (x.metadata->>'discount_for_item'=li.id::text OR x.metadata->>'discount_term_id'=li.metadata->>'term_id')) THEN$b$);
 IF d=old OR position('THEN CONTINUE; END IF;' in substring(d from position('discount_kind'' = ''early''' in d) for 280))>0 OR position('Partial payments may complete' in d)=0 OR position('AND NOT EXISTS (SELECT 1 FROM invoice_items x WHERE x.invoice_id=inv.id' in d)=0 THEN RAISE EXCEPTION 'Prepayment patch did not match'; END IF;
 EXECUTE d;
END $patch$;