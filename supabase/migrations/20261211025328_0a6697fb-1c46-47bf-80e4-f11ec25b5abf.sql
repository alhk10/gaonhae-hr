CREATE OR REPLACE FUNCTION public._membership_valid_to(p_branch text, p_year int, p_rule text, p_from date, p_lessons int) RETURNS date
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_to date;
BEGIN
  IF p_rule IN ('term1','term2') THEN
    SELECT end_date INTO v_to FROM term_calendars WHERE branch_id = p_branch AND extract(year FROM start_date) = p_year AND end_date >= p_from
      ORDER BY start_date OFFSET CASE WHEN p_rule = 'term2' THEN 1 ELSE 0 END LIMIT 1;
  END IF;
  IF v_to IS NULL AND coalesce(p_lessons,0) > 0 THEN v_to := make_date(p_year,12,31); END IF;
  RETURN v_to;
END $$;
REVOKE ALL ON FUNCTION public._membership_valid_to(text,int,text,date,int) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._membership_line_label() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p record; inv record; v_year int; v_n int; v_to date; v_base text;
BEGIN
  SELECT name, metadata INTO p FROM products WHERE id = NEW.product_id;
  IF p.metadata IS NULL OR NOT (p.metadata ? 'membership_tier') THEN RETURN NEW; END IF;
  SELECT branch_id, issue_date INTO inv FROM invoices WHERE id = NEW.invoice_id;
  v_year := coalesce((p.metadata->>'membership_year')::int, 2027);
  v_n := coalesce((p.metadata->>'private_lessons')::int, 0);
  v_to := _membership_valid_to(inv.branch_id, v_year, p.metadata->>'expiry_rule', greatest(coalesce(inv.issue_date, current_date), make_date(v_year,1,1)), v_n);
  v_base := split_part(coalesce(nullif(NEW.description,''), p.name), ' — ', 1);
  NEW.description := v_base || ' — ' || CASE WHEN v_n = 0 THEN 'no private lessons'
    ELSE 'includes ' || v_n || ' private lesson' || CASE WHEN v_n > 1 THEN 's' ELSE '' END || ', expires ' || to_char(v_to, 'DD/MM/YYYY') END;
  NEW.metadata := coalesce(NEW.metadata,'{}'::jsonb) || jsonb_build_object('private_lessons', v_n, 'private_lessons_expire', v_to);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aa_membership_line_label ON public.invoice_items;
CREATE TRIGGER aa_membership_line_label BEFORE INSERT ON public.invoice_items FOR EACH ROW EXECUTE FUNCTION public._membership_line_label();

CREATE OR REPLACE FUNCTION public._membership_from_item() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE p record; inv record; v_year int; v_n int; v_to date;
BEGIN
  SELECT metadata INTO p FROM products WHERE id = NEW.product_id;
  IF p.metadata IS NULL OR NOT (p.metadata ? 'membership_tier') THEN RETURN NEW; END IF;
  SELECT id, student_id, branch_id, issue_date INTO inv FROM invoices WHERE id = NEW.invoice_id;
  IF inv.student_id IS NULL THEN RETURN NEW; END IF;
  v_year := coalesce((p.metadata->>'membership_year')::int, 2027);
  v_n := coalesce((p.metadata->>'private_lessons')::int, 0);
  v_to := coalesce(nullif(NEW.metadata->>'private_lessons_expire','')::date,
    _membership_valid_to(inv.branch_id, v_year, p.metadata->>'expiry_rule', greatest(coalesce(inv.issue_date, current_date), make_date(v_year,1,1)), v_n));
  INSERT INTO student_memberships (student_id, membership_year, tier, branch_id, invoice_id, invoice_item_id, private_lessons_total, valid_to)
  VALUES (inv.student_id, v_year, p.metadata->>'membership_tier', inv.branch_id, inv.id, NEW.id, v_n, v_to)
  ON CONFLICT (student_id, membership_year) DO NOTHING;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public._membership_on_refund() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF coalesce(NEW.metadata->>'refunded','') = 'true' AND coalesce(OLD.metadata->>'refunded','') <> 'true' THEN
    DELETE FROM student_memberships WHERE invoice_item_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_membership_on_refund ON public.invoice_items;
CREATE TRIGGER zz_membership_on_refund AFTER UPDATE OF metadata ON public.invoice_items FOR EACH ROW EXECUTE FUNCTION public._membership_on_refund();

CREATE OR REPLACE FUNCTION public._membership_on_invoice_cancel() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF lower(coalesce(NEW.status,'')) IN ('cancelled','refunded','void') AND lower(coalesce(OLD.status,'')) NOT IN ('cancelled','refunded','void') THEN
    DELETE FROM student_memberships WHERE invoice_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_membership_on_invoice_cancel ON public.invoices;
CREATE TRIGGER zz_membership_on_invoice_cancel AFTER UPDATE OF status ON public.invoices FOR EACH ROW EXECUTE FUNCTION public._membership_on_invoice_cancel();

REVOKE ALL ON FUNCTION public._membership_line_label(), public._membership_on_refund(), public._membership_on_invoice_cancel() FROM PUBLIC, anon, authenticated;