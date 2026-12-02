CREATE OR REPLACE FUNCTION public._link_discount_override_log()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_student uuid; v_name text;
BEGIN
  SELECT student_id INTO v_student FROM invoices WHERE id = NEW.invoice_id;
  IF v_student IS NULL THEN RETURN NEW; END IF;
  SELECT name INTO v_name FROM products WHERE id = NEW.product_id;
  UPDATE invoice_discount_override_log o SET invoice_id = NEW.invoice_id
   WHERE o.invoice_id IS NULL AND o.student_id = v_student
     AND o.created_at BETWEEN now() - interval '60 minutes' AND now() + interval '1 minute'
     AND (o.product_name = v_name OR o.product_name = NEW.description);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_link_discount_override_log ON public.invoice_items;
CREATE TRIGGER trg_link_discount_override_log AFTER INSERT ON public.invoice_items
FOR EACH ROW EXECUTE FUNCTION public._link_discount_override_log();

-- Backfill: nearest invoice for same student with matching product, created up to 60 min after the log
UPDATE invoice_discount_override_log o SET invoice_id = m.invoice_id
FROM (
  SELECT DISTINCT ON (o2.id) o2.id, i.id AS invoice_id
  FROM invoice_discount_override_log o2
  JOIN invoices i ON i.student_id = o2.student_id
   AND i.created_at BETWEEN o2.created_at - interval '2 minutes' AND o2.created_at + interval '60 minutes'
  JOIN invoice_items ii ON ii.invoice_id = i.id
  LEFT JOIN products p ON p.id = ii.product_id
  WHERE o2.invoice_id IS NULL AND (p.name = o2.product_name OR ii.description = o2.product_name)
  ORDER BY o2.id, abs(extract(epoch FROM i.created_at - o2.created_at))
) m WHERE m.id = o.id;

DROP FUNCTION IF EXISTS public.access_discount_overrides(text);
CREATE FUNCTION public.access_discount_overrides(p_password text)
 RETURNS TABLE(id uuid, student_id uuid, student_name text, branch_name text, term_name text, product_name text, discount_amount numeric, reason text, password_label text, created_at timestamptz, seen_at timestamptz, invoice_id uuid, invoice_number text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF public._access_scope_read(p_password) IS DISTINCT FROM '*' THEN RAISE EXCEPTION 'All-branch password required'; END IF;
  RETURN QUERY SELECT o.id, o.student_id, trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')), b.name, t.name,
    o.product_name, o.discount_amount, o.reason, o.password_label, o.created_at, o.seen_at, o.invoice_id, i.invoice_number
  FROM invoice_discount_override_log o LEFT JOIN students s ON s.id=o.student_id
  LEFT JOIN branches b ON b.id::text=o.branch_id::text LEFT JOIN term_calendars t ON t.id=o.term_id
  LEFT JOIN invoices i ON i.id=o.invoice_id
  ORDER BY o.created_at DESC LIMIT 300;
END $function$;
GRANT EXECUTE ON FUNCTION public.access_discount_overrides(text) TO anon, authenticated;