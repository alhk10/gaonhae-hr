-- 1. Live membership lines for a student
CREATE OR REPLACE FUNCTION public._membership_live_lines(p_student uuid)
RETURNS TABLE(item_id uuid, invoice_id uuid, yr int, tier text, branch_id text, lessons int, valid_to date, paid boolean, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT ii.id, i.id, y.yr, p.metadata->>'membership_tier', i.branch_id::text, n.n,
    coalesce(nullif(ii.metadata->>'private_lessons_expire','')::date,
      public._membership_valid_to(i.branch_id::text, y.yr, p.metadata->>'expiry_rule',
        greatest(coalesce(i.issue_date, current_date), make_date(y.yr,1,1)), n.n)),
    lower(coalesce(i.status::text,'')) IN ('paid','verified'), ii.created_at
  FROM invoices i
  JOIN invoice_items ii ON ii.invoice_id = i.id
  JOIN products p ON p.id = ii.product_id
  CROSS JOIN LATERAL (SELECT coalesce(nullif(p.metadata->>'membership_year','')::int, extract(year FROM coalesce(i.issue_date, i.created_at::date))::int) AS yr) y
  CROSS JOIN LATERAL (SELECT coalesce(nullif(p.metadata->>'private_lessons','')::int, 0) AS n) n
  WHERE i.student_id = p_student AND p.metadata ? 'membership_tier'
    AND lower(coalesce(i.status::text,'')) NOT IN ('cancelled','refunded','void')
    AND coalesce(ii.metadata->>'refunded','') <> 'true'
$fn$;

-- 2. Keep one membership record per student and year in step with those lines
CREATE OR REPLACE FUNCTION public._membership_sync(p_student uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r record;
BEGIN
  IF p_student IS NULL THEN RETURN; END IF;
  FOR r IN
    SELECT DISTINCT ON (l.yr) l.item_id, l.invoice_id, l.yr, l.tier, l.branch_id, l.lessons, l.valid_to
    FROM public._membership_live_lines(p_student) l
    LEFT JOIN student_memberships m ON m.student_id = p_student AND m.membership_year = l.yr
    ORDER BY l.yr, l.paid DESC, (m.invoice_item_id = l.item_id) DESC NULLS LAST, l.created_at
  LOOP
    INSERT INTO student_memberships (student_id, membership_year, tier, branch_id, invoice_id, invoice_item_id, private_lessons_total, valid_to)
    VALUES (p_student, r.yr, r.tier, r.branch_id, r.invoice_id, r.item_id, r.lessons, r.valid_to)
    ON CONFLICT (student_id, membership_year) DO UPDATE
      SET tier = excluded.tier, branch_id = excluded.branch_id, invoice_id = excluded.invoice_id,
          invoice_item_id = excluded.invoice_item_id, private_lessons_total = excluded.private_lessons_total,
          valid_to = excluded.valid_to,
          private_lessons_used = least(student_memberships.private_lessons_used, excluded.private_lessons_total)
      WHERE student_memberships.invoice_item_id IS DISTINCT FROM excluded.invoice_item_id;
  END LOOP;
  DELETE FROM student_memberships m WHERE m.student_id = p_student
    AND NOT EXISTS (SELECT 1 FROM public._membership_live_lines(p_student) l WHERE l.yr = m.membership_year);
END $fn$;

-- 3. Triggers
CREATE OR REPLACE FUNCTION public._membership_from_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM products WHERE id = OLD.product_id AND metadata ? 'membership_tier') THEN
      PERFORM public._membership_sync((SELECT student_id FROM invoices WHERE id = OLD.invoice_id));
    END IF;
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM products WHERE id = NEW.product_id AND metadata ? 'membership_tier')
     OR (TG_OP = 'UPDATE' AND OLD.product_id IS DISTINCT FROM NEW.product_id
         AND EXISTS (SELECT 1 FROM products WHERE id = OLD.product_id AND metadata ? 'membership_tier')) THEN
    PERFORM public._membership_sync((SELECT student_id FROM invoices WHERE id = NEW.invoice_id));
  END IF;
  RETURN NEW;
END $fn$;

DROP TRIGGER IF EXISTS zz_membership_on_refund ON public.invoice_items;
CREATE TRIGGER zz_membership_on_refund AFTER UPDATE OF metadata, product_id ON public.invoice_items
  FOR EACH ROW EXECUTE FUNCTION public._membership_from_item();
DROP TRIGGER IF EXISTS zz_membership_item_delete ON public.invoice_items;
CREATE TRIGGER zz_membership_item_delete AFTER DELETE ON public.invoice_items
  FOR EACH ROW EXECUTE FUNCTION public._membership_from_item();
DROP FUNCTION IF EXISTS public._membership_on_refund();

CREATE OR REPLACE FUNCTION public._membership_on_invoice_cancel()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM student_memberships WHERE student_id = OLD.student_id) THEN
      PERFORM public._membership_sync(OLD.student_id);
    END IF;
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM invoice_items ii JOIN products p ON p.id = ii.product_id
             WHERE ii.invoice_id = NEW.id AND p.metadata ? 'membership_tier') THEN
    PERFORM public._membership_sync(NEW.student_id);
    IF OLD.student_id IS DISTINCT FROM NEW.student_id THEN PERFORM public._membership_sync(OLD.student_id); END IF;
  END IF;
  RETURN NEW;
END $fn$;

DROP TRIGGER IF EXISTS zz_membership_on_invoice_cancel ON public.invoices;
CREATE TRIGGER zz_membership_on_invoice_cancel AFTER UPDATE OF status, student_id, issue_date ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public._membership_on_invoice_cancel();
DROP TRIGGER IF EXISTS zz_membership_on_invoice_delete ON public.invoices;
CREATE TRIGGER zz_membership_on_invoice_delete AFTER DELETE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public._membership_on_invoice_cancel();

-- 4. Only yearly-tier products (Singapore) get the private-lesson wording
CREATE OR REPLACE FUNCTION public._membership_line_label()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE p record; inv record; v_year int; v_n int; v_to date; v_base text;
BEGIN
  SELECT name, metadata INTO p FROM products WHERE id = NEW.product_id;
  IF p.metadata IS NULL OR NOT (p.metadata ? 'membership_tier') OR NOT (p.metadata ? 'membership_year') THEN RETURN NEW; END IF;
  SELECT branch_id, issue_date INTO inv FROM invoices WHERE id = NEW.invoice_id;
  v_year := coalesce((p.metadata->>'membership_year')::int, 2027);
  v_n := coalesce((p.metadata->>'private_lessons')::int, 0);
  v_to := _membership_valid_to(inv.branch_id, v_year, p.metadata->>'expiry_rule', greatest(coalesce(inv.issue_date, current_date), make_date(v_year,1,1)), v_n);
  v_base := split_part(coalesce(nullif(NEW.description,''), p.name), ' — ', 1);
  NEW.description := v_base || ' — ' || CASE WHEN v_n = 0 THEN 'no private lessons'
    ELSE 'includes ' || v_n || ' private lesson' || CASE WHEN v_n > 1 THEN 's' ELSE '' END || ', expires ' || to_char(v_to, 'DD/MM/YYYY') END;
  NEW.metadata := coalesce(NEW.metadata,'{}'::jsonb) || jsonb_build_object('private_lessons', v_n, 'private_lessons_expire', v_to);
  RETURN NEW;
END $fn$;

-- 5. Singapore price rule only for Singapore branches
CREATE OR REPLACE FUNCTION public.membership_price(p_branch_id text, p_tier text)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM branches b WHERE b.id::text = p_branch_id AND lower(coalesce(b.country,'')) = 'singapore')
    THEN public._membership_price(p_branch_id, p_tier, NULL) END
$fn$;

-- 6. Badges: the current year's membership
DROP FUNCTION IF EXISTS public.access_memberships_list(text, uuid[]);
CREATE FUNCTION public.access_memberships_list(p_password text, p_student_ids uuid[])
RETURNS TABLE(id uuid, student_id uuid, tier text, branch_id text, private_lessons_total integer, private_lessons_used integer, valid_to date, invoice_id uuid, invoice_status text, membership_year integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_scope text; v_year int := extract(year FROM (now() AT TIME ZONE 'Asia/Singapore'))::int;
BEGIN
  IF public.sms_is_superadmin() THEN v_scope := '*'; ELSE v_scope := public._access_scope(p_password); END IF;
  IF v_scope IS NULL OR v_scope = '' THEN RAISE EXCEPTION 'A valid /access password is required'; END IF;
  RETURN QUERY SELECT DISTINCT ON (m.student_id) m.id, m.student_id, m.tier, m.branch_id, m.private_lessons_total, m.private_lessons_used, m.valid_to, m.invoice_id, i.status::text, m.membership_year
    FROM student_memberships m LEFT JOIN invoices i ON i.id = m.invoice_id
    WHERE m.student_id = ANY(p_student_ids) AND m.membership_year >= v_year
      AND (v_scope = '*' OR public._scope_has(v_scope, m.branch_id) OR EXISTS (SELECT 1 FROM students s WHERE s.id = m.student_id AND public._scope_has(v_scope, s.branch_id::text)))
    ORDER BY m.student_id, (lower(coalesce(i.status::text,'')) IN ('paid','verified')) DESC, m.membership_year;
END $fn$;

-- 7. Membership tab
DROP FUNCTION IF EXISTS public.access_membership_payments(text);
CREATE FUNCTION public.access_membership_payments(p_password text, p_year integer DEFAULT 2027)
RETURNS TABLE(membership_id uuid, student_id uuid, student_name text, student_status text, branch_id text, branch_name text, country text,
  membership_year integer, tier text, private_lessons_total integer, private_lessons_used integer, valid_to date,
  invoice_id uuid, invoice_number text, invoice_status text, invoice_date date, line_amount numeric, list_price numeric,
  balance_due numeric, currency text, status text, paid_term1 boolean,
  payment_id uuid, payment_amount numeric, payment_scan_amount numeric, payment_status text, payment_method text, payment_date timestamptz, proof_url text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_scope text; v_year int := coalesce(p_year, 2027);
BEGIN
  IF public.sms_is_superadmin() THEN v_scope := '*'; ELSE v_scope := public._access_scope(p_password); END IF;
  IF v_scope IS NULL OR v_scope = '' THEN RAISE EXCEPTION 'A valid /access password is required'; END IF;
  RETURN QUERY
  SELECT m.id, s.id, trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')), s.status::text, s.branch_id::text, b.name::text, b.country::text,
    m.membership_year, m.tier, m.private_lessons_total, m.private_lessons_used, m.valid_to,
    i.id, i.invoice_number::text, i.status::text, i.issue_date::date, c.charged,
    CASE WHEN lower(coalesce(b.country,'')) LIKE 's%' THEN public._membership_price(i.branch_id::text, m.tier, i.issue_date::date) END,
    i.balance_due, coalesce(b.currency, CASE WHEN lower(coalesce(b.country,'')) LIKE 'au%' THEN 'AUD' ELSE 'SGD' END)::text,
    CASE
      WHEN lower(coalesce(i.status::text,'')) IN ('paid','verified') THEN 'paid'
      WHEN pa.short > 0 THEN 'shortage'
      WHEN pa.pending > 0 THEN 'pending'
      WHEN pa.live = 0 AND pa.rejected > 0 THEN 'rejected'
      WHEN coalesce(i.balance_due,0) > 0 AND coalesce(i.balance_due,0) + 0.005 < coalesce(c.charged,0) THEN 'part-paid'
      ELSE 'unpaid' END,
    false,
    p.id, p.amount, p.proof_scan_amount, coalesce(p.verification_status, CASE WHEN p.is_verified THEN 'verified' END)::text, p.payment_method::text, p.created_at, p.proof_of_payment_url::text
  FROM student_memberships m
  JOIN students s ON s.id = m.student_id
  LEFT JOIN branches b ON b.id::text = s.branch_id::text
  LEFT JOIN invoices i ON i.id = m.invoice_id
  LEFT JOIN invoice_items ii ON ii.id = m.invoice_item_id
  LEFT JOIN LATERAL (SELECT CASE WHEN ii.metadata->>'source' = 'public_hello_chat' AND coalesce(ii.metadata->>'tax_inclusive','false') = 'false'
      THEN round(ii.total_amount + coalesce(ii.tax_amount,0), 2) ELSE ii.total_amount END AS charged) c ON true
  LEFT JOIN LATERAL (SELECT
      count(*) FILTER (WHERE coalesce(pp.verification_status,'') = 'rejected') AS rejected,
      count(*) FILTER (WHERE coalesce(pp.verification_status,'') <> 'rejected') AS live,
      count(*) FILTER (WHERE coalesce(pp.verification_status, CASE WHEN pp.is_verified THEN 'verified' ELSE 'pending' END) = 'pending') AS pending,
      count(*) FILTER (WHERE coalesce(pp.verification_status, CASE WHEN pp.is_verified THEN 'verified' ELSE 'pending' END) = 'pending'
        AND pp.proof_scan_amount IS NOT NULL AND pp.proof_scan_amount + 0.005 < pp.amount) AS short
    FROM payments pp WHERE pp.invoice_id = i.id) pa ON true
  LEFT JOIN LATERAL (SELECT pp.* FROM payments pp WHERE pp.invoice_id = i.id AND coalesce(pp.verification_status,'') <> 'rejected'
      AND (pp.created_at >= ii.created_at - interval '1 minute' OR lower(coalesce(i.status::text,'')) IN ('paid','verified'))
    ORDER BY pp.created_at DESC LIMIT 1) p ON true
  WHERE m.membership_year = v_year
    AND (v_scope = '*' OR public._scope_has(v_scope, s.branch_id::text))
  UNION ALL
  SELECT NULL::uuid, s.id, trim(coalesce(s.first_name,'')||' '||coalesce(s.last_name,'')), s.status::text, s.branch_id::text, b.name::text, b.country::text,
    v_year, NULL::text, 0, 0, NULL::date, NULL::uuid, NULL::text, NULL::text, NULL::date, NULL::numeric, NULL::numeric,
    NULL::numeric, coalesce(b.currency, CASE WHEN lower(coalesce(b.country,'')) LIKE 'au%' THEN 'AUD' ELSE 'SGD' END)::text, 'none'::text,
    (v_year = 2027 AND lower(coalesce(b.country,'')) LIKE 's%' AND public._membership_t1_invoice(s.id) IS NOT NULL),
    NULL::uuid, NULL::numeric, NULL::numeric, NULL::text, NULL::text, NULL::timestamptz, NULL::text
  FROM students s JOIN branches b ON b.id::text = s.branch_id::text
  WHERE s.status::text IN ('active','trial')
    AND ((lower(coalesce(b.country,'')) LIKE 's%' AND v_year >= 2027) OR lower(b.name) = 'morley')
    AND NOT EXISTS (SELECT 1 FROM student_memberships m WHERE m.student_id = s.id AND m.membership_year = v_year)
    AND (v_scope = '*' OR public._scope_has(v_scope, s.branch_id::text));
END $fn$;

REVOKE ALL ON FUNCTION public._membership_live_lines(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._membership_sync(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._membership_live_lines(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public._membership_sync(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.access_memberships_list(text, uuid[]) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.access_membership_payments(text, integer) TO anon, authenticated, service_role;

-- 8. /hello new checkout: membership lines are GST-included and priced by the server
DO $do$
DECLARE d text := pg_get_functiondef('public.submit_public_chat_invoice(uuid,uuid,text,text,jsonb,numeric,text,text,text)'::regprocedure);
  pairs text[][] := ARRAY[
    [$a$v_sib_use numeric;$a$, $a$v_sib_use numeric; v_line_incl boolean; v_incl_net numeric := 0; v_incl_tax numeric := 0;$a$],
    [$a$    v_line_total := round(v_customer_unit * v_qty, 2);$a$,
     $a$    v_line_incl := v_tax_inclusive;
    IF v_product.metadata ? 'membership_tier' AND v_product.metadata ? 'membership_year' THEN
      v_qty := 1;
      v_customer_unit := public._membership_price(p_branch_id, v_product.metadata->>'membership_tier');
      v_line_incl := true;
    END IF;
    v_line_total := round(v_customer_unit * v_qty, 2);$a$],
    [$a$IF v_tax_inclusive AND v_tax_rate > 0 THEN$a$, $a$IF v_line_incl AND v_tax_rate > 0 THEN$a$],
    [$a$    v_subtotal := v_subtotal + v_line_net;$a$,
     $a$    IF v_line_incl AND NOT v_tax_inclusive AND v_tax_rate > 0 THEN
      v_line_tax := round((v_line_total - v_discount) - (v_line_net - v_discount_net), 2);
      v_incl_net := v_incl_net + v_line_net - v_discount_net;
      v_incl_tax := v_incl_tax + v_line_tax;
    END IF;
    v_subtotal := v_subtotal + v_line_net;$a$],
    [$a$'tax_inclusive', v_tax_inclusive,$a$, $a$'tax_inclusive', v_line_incl,$a$],
    [$a$v_tax_amount := public._tax_floor(v_net_total * v_tax_rate);$a$,
     $a$v_tax_amount := public._tax_floor((v_net_total - v_incl_net) * v_tax_rate) + v_incl_tax;$a$]
  ];
  i int;
BEGIN
  FOR i IN 1 .. array_length(pairs, 1) LOOP
    IF position(pairs[i][1] IN d) = 0 THEN RAISE EXCEPTION 'submit_public_chat_invoice patch % not found', i; END IF;
    d := replace(d, pairs[i][1], pairs[i][2]);
  END LOOP;
  EXECUTE d;
END $do$;

-- 9. Morley: Basic membership, existing lines become memberships
UPDATE public.products SET metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('membership_tier','basic','country','australia','private_lessons',0,'expiry_rule','none')
WHERE id = '188011bf-2e82-499d-a3bd-e9d82258b965';

DO $do$
DECLARE s uuid;
BEGIN
  FOR s IN SELECT DISTINCT i.student_id FROM invoices i JOIN invoice_items ii ON ii.invoice_id = i.id JOIN products p ON p.id = ii.product_id
           WHERE p.metadata ? 'membership_tier' AND i.student_id IS NOT NULL LOOP
    PERFORM public._membership_sync(s);
  END LOOP;
END $do$;