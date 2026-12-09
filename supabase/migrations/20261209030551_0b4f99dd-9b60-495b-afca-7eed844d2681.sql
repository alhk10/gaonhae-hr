
-- Products
INSERT INTO product_categories (name) SELECT 'Membership' WHERE NOT EXISTS (SELECT 1 FROM product_categories WHERE name='Membership');

INSERT INTO products (sku, name, description, category_id, base_price, tax_rate, is_active, is_service, metadata)
SELECT v.sku, v.name, v.descr, (SELECT id FROM product_categories WHERE name='Membership' LIMIT 1), v.price, 9, true, true,
  jsonb_build_object('membership_tier', v.tier, 'private_lessons', v.pl, 'expiry_rule', v.er, 'membership_year', 2027, 'gst_included', true, 'country', 'singapore')
FROM (VALUES
  ('MEM-2027-BASIC','2027 Basic Membership','Annual membership 2027. $40, prorated $10 per term','basic',40::numeric,0,'none'),
  ('MEM-2027-SILVER','2027 Silver Membership','Basic Membership plus 1 private lesson within the first term','silver',100,1,'term1'),
  ('MEM-2027-GOLD','2027 Gold Membership','Basic Membership plus 2 private lessons within the first 2 terms','gold',150,2,'term2'),
  ('MEM-2027-PLATINUM','2027 Platinum Membership','Basic Membership plus 4 private lessons within the year','platinum',200,4,'year')
) v(sku,name,descr,tier,price,pl,er)
WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.sku = v.sku);

INSERT INTO products (sku, name, description, category_id, base_price, tax_rate, is_active, is_service, metadata)
SELECT 'DISC-EARLY-2027', '2027 Early Payment Discount', 'Extra $10 for full-term 2027 fees paid on or before 31/12/2026',
  (SELECT category_id FROM products WHERE metadata->>'discount_kind'='early' LIMIT 1), 0, 0, false, true,
  jsonb_build_object('discount_kind','early_2027','hidden',true)
WHERE NOT EXISTS (SELECT 1 FROM products WHERE metadata->>'discount_kind'='early_2027');

-- Memberships table
CREATE TABLE public.student_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  membership_year int NOT NULL,
  tier text NOT NULL,
  branch_id text,
  invoice_id uuid,
  invoice_item_id uuid REFERENCES public.invoice_items(id) ON DELETE CASCADE,
  private_lessons_total int NOT NULL DEFAULT 0,
  private_lessons_used int NOT NULL DEFAULT 0,
  valid_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, membership_year)
);
GRANT SELECT ON public.student_memberships TO authenticated;
GRANT ALL ON public.student_memberships TO service_role;
ALTER TABLE public.student_memberships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Superadmins read memberships" ON public.student_memberships FOR SELECT TO authenticated USING (public.sms_is_superadmin());
CREATE TRIGGER update_student_memberships_updated_at BEFORE UPDATE ON public.student_memberships FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Basic prorated: $10 per 2027 term not yet ended at the branch (max 4)
CREATE OR REPLACE FUNCTION public._membership_price(p_branch_id text, p_tier text, p_on date DEFAULT NULL)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_on date := coalesce(p_on, (now() AT TIME ZONE 'Asia/Singapore')::date); v_n int;
BEGIN
  IF p_tier = 'silver' THEN RETURN 100; ELSIF p_tier = 'gold' THEN RETURN 150; ELSIF p_tier = 'platinum' THEN RETURN 200;
  ELSIF p_tier <> 'basic' THEN RETURN NULL; END IF;
  SELECT count(*) INTO v_n FROM term_calendars WHERE branch_id = p_branch_id AND extract(year FROM start_date) = 2027 AND end_date >= v_on;
  IF v_n = 0 AND v_on < DATE '2027-01-01' THEN v_n := 4; END IF;
  RETURN 10 * least(greatest(v_n, 1), 4);
END $$;
GRANT EXECUTE ON FUNCTION public._membership_price(text, text, date) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.membership_price(p_branch_id text, p_tier text)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$ SELECT public._membership_price(p_branch_id, p_tier, NULL) $$;
GRANT EXECUTE ON FUNCTION public.membership_price(text, text) TO anon, authenticated;

-- Create the membership record whenever a membership line is saved (any path)
CREATE OR REPLACE FUNCTION public._membership_from_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p record; inv record; v_year int; v_from date; v_to date; v_n int;
BEGIN
  SELECT metadata INTO p FROM products WHERE id = NEW.product_id;
  IF p.metadata IS NULL OR NOT (p.metadata ? 'membership_tier') THEN RETURN NEW; END IF;
  SELECT id, student_id, branch_id, issue_date INTO inv FROM invoices WHERE id = NEW.invoice_id;
  IF inv.student_id IS NULL THEN RETURN NEW; END IF;
  v_year := coalesce((p.metadata->>'membership_year')::int, 2027);
  v_n := coalesce((p.metadata->>'private_lessons')::int, 0);
  v_from := greatest(coalesce(inv.issue_date, current_date), make_date(v_year,1,1));
  IF p.metadata->>'expiry_rule' IN ('term1','term2') THEN
    SELECT end_date INTO v_to FROM term_calendars WHERE branch_id = inv.branch_id AND extract(year FROM start_date) = v_year AND end_date >= v_from
      ORDER BY start_date OFFSET CASE WHEN p.metadata->>'expiry_rule' = 'term2' THEN 1 ELSE 0 END LIMIT 1;
  END IF;
  IF v_to IS NULL AND v_n > 0 THEN v_to := make_date(v_year,12,31); END IF;
  INSERT INTO student_memberships (student_id, membership_year, tier, branch_id, invoice_id, invoice_item_id, private_lessons_total, valid_to)
  VALUES (inv.student_id, v_year, p.metadata->>'membership_tier', inv.branch_id, inv.id, NEW.id, v_n, v_to)
  ON CONFLICT (student_id, membership_year) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_membership_from_item AFTER INSERT ON public.invoice_items FOR EACH ROW EXECUTE FUNCTION public._membership_from_item();

-- /hello: status + add to Term 1 invoice
CREATE OR REPLACE FUNCTION public._membership_t1_invoice(p_student_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT i.id FROM invoices i JOIN invoice_items ii ON ii.invoice_id = i.id
  JOIN term_calendars t ON t.id::text = ii.metadata->>'term_id'
  JOIN products pr ON pr.id = ii.product_id JOIN product_categories pc ON pc.id = pr.category_id
  WHERE i.student_id = p_student_id AND pc.name = 'Classes' AND t.start_date BETWEEN DATE '2027-01-01' AND DATE '2027-02-28'
    AND lower(i.status) IN ('paid','verified') AND coalesce((ii.metadata->>'refunded')::boolean,false) = false
  ORDER BY i.created_at LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.hello_membership_status(p_session_id uuid, p_student_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_branch text; v_country text; v_inv uuid; v_m record; v_no text;
BEGIN
  IF NOT public._validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
  SELECT s.branch_id, b.country INTO v_branch, v_country FROM students s LEFT JOIN branches b ON b.id = s.branch_id WHERE s.id = p_student_id;
  IF lower(coalesce(v_country,'')) <> 'singapore' THEN RETURN jsonb_build_object('eligible', false); END IF;
  SELECT tier, private_lessons_total, private_lessons_used, valid_to INTO v_m FROM student_memberships WHERE student_id = p_student_id AND membership_year = 2027;
  IF FOUND THEN RETURN jsonb_build_object('eligible', false, 'tier', v_m.tier); END IF;
  v_inv := public._membership_t1_invoice(p_student_id);
  IF v_inv IS NULL THEN RETURN jsonb_build_object('eligible', false); END IF;
  SELECT invoice_number INTO v_no FROM invoices WHERE id = v_inv;
  RETURN jsonb_build_object('eligible', true, 'invoice_id', v_inv, 'invoice_number', v_no,
    'options', jsonb_build_array(
      jsonb_build_object('tier','basic','price', public._membership_price(v_branch,'basic'),'lessons',0),
      jsonb_build_object('tier','silver','price', 100,'lessons',1),
      jsonb_build_object('tier','gold','price', 150,'lessons',2),
      jsonb_build_object('tier','platinum','price', 200,'lessons',4)));
END $$;
GRANT EXECUTE ON FUNCTION public.hello_membership_status(uuid, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.hello_add_membership(p_session_id uuid, p_student_id uuid, p_tier text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_branch text; v_country text; v_inv record; v_prod record; v_price numeric; v_tax numeric; v_id uuid;
BEGIN
  IF NOT public._validate_public_chat_session(p_session_id, p_student_id, NULL) THEN RAISE EXCEPTION 'Invalid chat session'; END IF;
  SELECT s.branch_id, b.country INTO v_branch, v_country FROM students s LEFT JOIN branches b ON b.id = s.branch_id WHERE s.id = p_student_id;
  IF lower(coalesce(v_country,'')) <> 'singapore' THEN RAISE EXCEPTION 'Membership is for Singapore branches'; END IF;
  IF EXISTS (SELECT 1 FROM student_memberships WHERE student_id = p_student_id AND membership_year = 2027) THEN RAISE EXCEPTION 'A 2027 membership is already on record'; END IF;
  SELECT * INTO v_inv FROM invoices WHERE id = public._membership_t1_invoice(p_student_id) FOR UPDATE;
  IF v_inv.id IS NULL THEN RAISE EXCEPTION 'Please pay 2027 Term 1 fees first'; END IF;
  SELECT id, name INTO v_prod FROM products WHERE metadata->>'membership_tier' = p_tier AND (metadata->>'membership_year')::int = 2027 LIMIT 1;
  IF v_prod.id IS NULL THEN RAISE EXCEPTION 'Unknown membership'; END IF;
  v_price := public._membership_price(v_branch, p_tier);
  v_tax := round(v_price - v_price / 1.09, 2);
  INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
  VALUES (v_inv.id, v_prod.id, v_prod.name, 1, v_price, 0.09, v_tax, v_price,
    jsonb_build_object('membership_tier', p_tier, 'membership_year', 2027, 'gst_included', true, 'source', 'hello'), 'public_hello_chat_membership', 'public_hello_chat_membership')
  RETURNING id INTO v_id;
  UPDATE invoices SET subtotal = round(coalesce(subtotal,0) + v_price - v_tax, 2), tax_amount = round(coalesce(tax_amount,0) + v_tax, 2),
    total_amount = round(coalesce(total_amount,0) + v_price, 2), updated_at = now() WHERE id = v_inv.id;
  PERFORM public.recalc_invoice_from_payments(v_inv.id);
  RETURN (SELECT jsonb_build_object('invoice_id', id, 'invoice_number', invoice_number, 'balance_due', balance_due) FROM invoices WHERE id = v_inv.id);
END $$;
GRANT EXECUTE ON FUNCTION public.hello_add_membership(uuid, uuid, text) TO anon, authenticated;

-- /access: list + use private lessons
CREATE OR REPLACE FUNCTION public.access_memberships_list(p_password text, p_student_ids uuid[])
RETURNS TABLE(id uuid, student_id uuid, tier text, branch_id text, private_lessons_total int, private_lessons_used int, valid_to date, invoice_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_scope text;
BEGIN
  IF public.sms_is_superadmin() THEN v_scope := '*'; ELSE v_scope := public._access_scope(p_password); END IF;
  IF v_scope IS NULL OR v_scope = '' THEN RAISE EXCEPTION 'A valid /access password is required'; END IF;
  RETURN QUERY SELECT m.id, m.student_id, m.tier, m.branch_id, m.private_lessons_total, m.private_lessons_used, m.valid_to, m.invoice_id
    FROM student_memberships m WHERE m.student_id = ANY(p_student_ids) AND m.membership_year = 2027
      AND (v_scope = '*' OR public._scope_has(v_scope, m.branch_id) OR EXISTS (SELECT 1 FROM students s WHERE s.id = m.student_id AND public._scope_has(v_scope, s.branch_id)));
END $$;
GRANT EXECUTE ON FUNCTION public.access_memberships_list(text, uuid[]) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_membership_use_lesson(p_password text, p_id uuid, p_delta int)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m record;
BEGIN
  SELECT * INTO m FROM student_memberships WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found'; END IF;
  PERFORM public._settings_guard(p_password, m.branch_id, false);
  IF p_delta > 0 AND m.valid_to IS NOT NULL AND (now() AT TIME ZONE 'Asia/Singapore')::date > m.valid_to THEN RAISE EXCEPTION 'Private lessons expired on %', to_char(m.valid_to,'DD/MM/YYYY'); END IF;
  IF m.private_lessons_used + p_delta < 0 OR m.private_lessons_used + p_delta > m.private_lessons_total THEN RAISE EXCEPTION 'No private lessons left to change'; END IF;
  UPDATE student_memberships SET private_lessons_used = private_lessons_used + p_delta WHERE id = p_id;
  RETURN jsonb_build_object('used', m.private_lessons_used + p_delta, 'total', m.private_lessons_total);
END $$;
GRANT EXECUTE ON FUNCTION public.access_membership_use_lesson(text, uuid, int) TO anon, authenticated;

-- Extra 2027 early discount: allowed amount
CREATE OR REPLACE FUNCTION public._hello_allowed_discounts(p_student_id uuid, p_term_id uuid, p_weeks integer, p_plan text, OUT early numeric, OUT sibling numeric)
 RETURNS record LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE t record; v_full integer; v_sib numeric; v_partial boolean; v_today date := (now() AT TIME ZONE 'Asia/Singapore')::date;
BEGIN
  early := 0; sibling := 0;
  IF p_term_id IS NULL THEN RETURN; END IF;
  SELECT start_date, total_weeks INTO t FROM term_calendars WHERE id = p_term_id;
  v_full := coalesce(t.total_weeks, 0);
  v_partial := coalesce(p_plan,'') = 'four_weeks' OR (p_plan IS NULL AND v_full > 0 AND p_weeks < v_full);
  IF NOT v_partial AND v_full IN (10,12) AND p_weeks >= v_full AND t.start_date IS NOT NULL AND v_today <= t.start_date THEN
    early := 10;
    IF extract(year FROM t.start_date) = 2027 AND v_today <= DATE '2026-12-31' THEN early := 20; END IF;
  END IF;
  IF p_weeks >= 4 THEN
    v_sib := public.get_public_sibling_discount(p_student_id);
    IF v_sib > 0 THEN
      IF v_partial THEN sibling := least(5, v_sib);
      ELSIF NOT public.sibling_discount_used(p_student_id, p_term_id) THEN sibling := v_sib; END IF;
    END IF;
  END IF;
END $function$;

-- Split: early above $10 on a 2027 term becomes its own "2027 Early Payment Discount" line
CREATE OR REPLACE FUNCTION public._split_line_discounts()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_md jsonb := coalesce(NEW.metadata,'{}'::jsonb);
  v_s numeric := 0; v_e numeric := 0; v_e2 numeric := 0; v_d numeric; v_gross numeric; v_total numeric; v_ld jsonb; v_ldv numeric; v_given numeric;
  v_sp uuid; v_ep uuid; v_ep2 uuid; v_tstart date;
BEGIN
  IF v_md ? 'discount_kind' OR v_md ? 'discount_split' THEN RETURN NEW; END IF;
  IF coalesce(v_md->>'sibling_discount','') NOT IN ('','false','0') THEN
    v_s := greatest(coalesce(nullif(v_md->>'sibling_discount_amount','')::numeric, 0), 0);
  END IF;
  IF coalesce(v_md->>'early_payment_discount','') NOT IN ('','false','0') THEN
    v_e := greatest(coalesce(nullif(v_md->>'early_payment_discount_amount','')::numeric, 0), 0);
  END IF;
  IF v_s + v_e <= 0 THEN RETURN NEW; END IF;
  SELECT id INTO v_sp FROM products WHERE metadata->>'discount_kind'='sibling' LIMIT 1;
  SELECT id INTO v_ep FROM products WHERE metadata->>'discount_kind'='early' LIMIT 1;
  SELECT id INTO v_ep2 FROM products WHERE metadata->>'discount_kind'='early_2027' LIMIT 1;
  IF v_sp IS NULL OR v_ep IS NULL THEN RETURN NEW; END IF;

  v_gross := round(coalesce(NEW.quantity,1) * coalesce(NEW.unit_price,0), 2);
  v_total := coalesce(NEW.total_amount,0);
  IF v_total < v_gross - 0.005 THEN
    v_given := round(v_gross - v_total, 2);
    v_e := least(v_e, v_given);
    v_s := least(v_s, v_given - v_e);
    v_d := v_s + v_e;
    IF v_d <= 0 THEN RETURN NEW; END IF;
    v_total := round(v_total + v_d, 2);
    v_ld := v_md->'line_discount';
    IF v_ld IS NOT NULL AND coalesce(v_ld->>'discount_type', v_ld->>'type') = 'amount' THEN
      v_ldv := coalesce(nullif(coalesce(v_ld->>'discount_value', v_ld->>'value'),'')::numeric,0) - v_d;
      IF v_ldv > 0.004 THEN v_md := jsonb_set(v_md, '{line_discount}', jsonb_build_object('discount_type','amount','discount_value', round(v_ldv,2)));
      ELSE v_md := v_md - 'line_discount'; END IF;
    END IF;
  END IF;
  IF v_e > 10 AND v_ep2 IS NOT NULL THEN
    BEGIN SELECT start_date INTO v_tstart FROM term_calendars WHERE id = nullif(v_md->>'term_id','')::uuid; EXCEPTION WHEN others THEN v_tstart := NULL; END;
    IF extract(year FROM v_tstart) = 2027 THEN v_e2 := v_e - 10; v_e := 10; END IF;
  END IF;
  v_md := (v_md - 'sibling_discount' - 'sibling_discount_amount' - 'early_payment_discount' - 'early_payment_discount_amount')
          || jsonb_build_object('discount_split', jsonb_build_object('sibling', v_s, 'early', v_e, 'early_2027', v_e2));
  UPDATE invoice_items SET total_amount = v_total, metadata = v_md WHERE id = NEW.id;

  IF v_e > 0 THEN
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (NEW.invoice_id, v_ep, 'Early Payment Discount', 1, -v_e, 0, 0, -v_e,
      jsonb_build_object('discount_kind','early','discount_for_item',NEW.id,'discount_term_id',v_md->>'term_id','source',v_md->>'source'), NEW.created_by, NEW.created_by);
  END IF;
  IF v_e2 > 0 THEN
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (NEW.invoice_id, v_ep2, '2027 Early Payment Discount', 1, -v_e2, 0, 0, -v_e2,
      jsonb_build_object('discount_kind','early_2027','discount_for_item',NEW.id,'discount_term_id',v_md->>'term_id','source',v_md->>'source'), NEW.created_by, NEW.created_by);
  END IF;
  IF v_s > 0 THEN
    INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, tax_amount, total_amount, metadata, created_by, updated_by)
    VALUES (NEW.invoice_id, v_sp, 'Sibling Discount', 1, -v_s, 0, 0, -v_s,
      jsonb_build_object('discount_kind','sibling','discount_for_item',NEW.id,'discount_term_id',v_md->>'term_id','source',v_md->>'source'), NEW.created_by, NEW.created_by);
  END IF;
  RETURN NEW;
END $function$;

-- Price lock: 2027 Term 1 fees invoiced on/before 31/12/2026 use today's prices with GST on top
CREATE OR REPLACE FUNCTION public._prepay_2027_locked(p_on date)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT (now() AT TIME ZONE 'Asia/Singapore')::date <= DATE '2026-12-31' AND coalesce(p_on, DATE '2027-01-02') < DATE '2027-03-01'
$$;

CREATE OR REPLACE FUNCTION public._gst_inclusive(p_country text, p_on date)
 RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT CASE lower(coalesce(p_country,''))
    WHEN 'australia' THEN true
    WHEN 'singapore' THEN coalesce(p_on, CURRENT_DATE) >= DATE '2027-01-02' AND NOT public._prepay_2027_locked(p_on)
    ELSE false END
$function$;

CREATE OR REPLACE FUNCTION public._product_term_price(p_product_id uuid, p_branch_id text, p_term_id uuid)
 RETURNS numeric LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT ptp.price
  FROM public.term_calendars t
  JOIN public.product_term_prices ptp
    ON ptp.product_id = p_product_id
   AND (ptp.branch_id = p_branch_id OR ptp.branch_id IS NULL)
   AND ptp.from_year * 10 + ptp.from_term <= public._term_key(t.year, t.term_number, t.name)
  WHERE t.id = p_term_id
    AND NOT (public._prepay_2027_locked(t.start_date) AND ptp.from_year = 2027 AND ptp.from_term = 1)
  ORDER BY (ptp.branch_id IS NULL), ptp.from_year DESC, ptp.from_term DESC
  LIMIT 1
$function$;
