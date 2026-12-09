DO $$ DECLARE s text; o text; BEGIN
  s := pg_get_functiondef('public.hello_apply_prepay_discount(uuid,uuid,uuid[])'::regprocedure);
  o := $o$      v_tax := CASE WHEN v_rate > 0 THEN _tax_floor((coalesce(inv.subtotal,0) - v_disc) * v_rate / 100) ELSE coalesce(inv.tax_amount,0) END;
      UPDATE invoices SET discount_amount = v_disc, tax_amount = v_tax,
        total_amount = round(coalesce(subtotal,0) - v_disc + v_tax, 2), updated_at = now() WHERE id = inv.id;$o$;
  IF position(o in s) = 0 THEN RAISE EXCEPTION 'pattern not found'; END IF;
  s := replace(s, o, $n$      v_tax := CASE WHEN v_rate > 0 AND coalesce(inv.tax_amount,0) > 0
                    THEN _tax_floor(greatest(round(inv.tax_amount * 100 / v_rate, 2) - v_delta, 0) * v_rate / 100)
                    ELSE coalesce(inv.tax_amount,0) END;
      UPDATE invoices SET discount_amount = v_disc, tax_amount = v_tax,
        total_amount = round(coalesce(inv.total_amount,0) - coalesce(inv.tax_amount,0) - v_delta + v_tax, 2), updated_at = now() WHERE id = inv.id;$n$);
  EXECUTE s;
END $$;