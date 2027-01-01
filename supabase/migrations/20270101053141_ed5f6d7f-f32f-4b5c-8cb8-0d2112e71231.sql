DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_get_functiondef('public.hello_apply_prepay_discount(uuid,uuid,uuid[])'::regprocedure); old:=d;
 d:=replace(d,$a$      IF v_today <= public._early_payment_deadline(t.start_date) THEN$a$,$b$      -- The extra expires independently when a branch's usual term-start deadline is later.
      IF _is_2027_t1(t.start_date) AND v_today > DATE '2027-01-04' THEN
        FOR d IN SELECT x.* FROM invoice_items x WHERE x.invoice_id=inv.id AND x.metadata->>'discount_kind'='early_2027'
          AND coalesce(x.metadata->>'manual_early','')<>'true'
          AND (x.metadata->>'discount_for_item'=li.id::text OR x.metadata->>'discount_term_id'=li.metadata->>'term_id') LOOP
          v_removed:=v_removed||to_jsonb(d); v_delta:=v_delta+d.total_amount;
          DELETE FROM invoice_items WHERE id=d.id;
        END LOOP;
      END IF;
      IF v_today <= public._early_payment_deadline(t.start_date) THEN$b$);
 IF d=old THEN RAISE EXCEPTION 'Extra-expiry patch did not match'; END IF;
 EXECUTE d;
END $patch$;