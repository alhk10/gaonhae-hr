CREATE TABLE public.product_term_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  branch_id text NULL,
  from_year int NOT NULL,
  from_term int NOT NULL,
  price numeric(12,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NULL
);
CREATE UNIQUE INDEX product_term_prices_uq ON public.product_term_prices (product_id, COALESCE(branch_id,''), from_year, from_term);
CREATE INDEX product_term_prices_branch_idx ON public.product_term_prices (branch_id);
GRANT SELECT ON public.product_term_prices TO anon, authenticated;
GRANT ALL ON public.product_term_prices TO service_role;
ALTER TABLE public.product_term_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read scheduled term prices" ON public.product_term_prices FOR SELECT TO anon, authenticated USING (true);

-- Term ordering key (year*10 + term number; falls back to "Term N" in the name)
CREATE OR REPLACE FUNCTION public._term_key(p_year int, p_term_number int, p_name text)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN p_year IS NULL THEN NULL ELSE p_year * 10 + COALESCE(p_term_number, NULLIF(substring(COALESCE(p_name,'') from '[Tt]erm\s*(\d)'),'')::int, 0) END
$$;

-- Effective scheduled price for a product at a branch for a term (NULL when none applies)
CREATE OR REPLACE FUNCTION public._product_term_price(p_product_id uuid, p_branch_id text, p_term_id uuid)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT ptp.price
  FROM public.term_calendars t
  JOIN public.product_term_prices ptp
    ON ptp.product_id = p_product_id
   AND (ptp.branch_id = p_branch_id OR ptp.branch_id IS NULL)
   AND ptp.from_year * 10 + ptp.from_term <= public._term_key(t.year, t.term_number, t.name)
  WHERE t.id = p_term_id
  ORDER BY (ptp.branch_id IS NULL), ptp.from_year DESC, ptp.from_term DESC
  LIMIT 1
$$;

-- All scheduled prices that apply to a branch's terms
CREATE OR REPLACE FUNCTION public.get_term_unit_prices(p_branch_id text)
RETURNS TABLE(product_id uuid, term_id uuid, unit_price numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT x.product_id, t.id, public._product_term_price(x.product_id, p_branch_id, t.id)
  FROM public.term_calendars t
  CROSS JOIN (SELECT DISTINCT product_id FROM public.product_term_prices WHERE branch_id = p_branch_id OR branch_id IS NULL) x
  WHERE t.branch_id = p_branch_id
    AND public._product_term_price(x.product_id, p_branch_id, t.id) IS NOT NULL
$$;
GRANT EXECUTE ON FUNCTION public.get_term_unit_prices(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.access_product_term_price_set(p_password text, p_product_id uuid, p_branch_id text, p_from_year int, p_from_term int, p_price numeric)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM public._settings_guard(p_password, NULLIF(p_branch_id,''), true);
  IF p_from_term NOT BETWEEN 1 AND 4 OR p_from_year < 2024 THEN RAISE EXCEPTION 'Pick a valid term'; END IF;
  IF p_price IS NULL OR p_price < 0 THEN RAISE EXCEPTION 'Price must be 0 or more'; END IF;
  DELETE FROM public.product_term_prices WHERE product_id = p_product_id AND COALESCE(branch_id,'') = COALESCE(NULLIF(p_branch_id,''),'') AND from_year = p_from_year AND from_term = p_from_term;
  INSERT INTO public.product_term_prices (product_id, branch_id, from_year, from_term, price, created_by)
  VALUES (p_product_id, NULLIF(p_branch_id,''), p_from_year, p_from_term, round(p_price,2), auth.uid()) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_product_term_price_delete(p_password text, p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._settings_guard(p_password, NULL, true);
  DELETE FROM public.product_term_prices WHERE id = p_id;
END $$;
GRANT EXECUTE ON FUNCTION public.access_product_term_price_set(text, uuid, text, int, int, numeric) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.access_product_term_price_delete(text, uuid) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._product_term_price(uuid, text, uuid) FROM anon;

-- /fees public submission uses the term price when scheduled
CREATE OR REPLACE FUNCTION public.submit_public_school_fees(p_first_name text, p_last_name text, p_email text, p_date_of_birth date, p_branch_id text, p_product_id uuid, p_term_id uuid, p_amount numeric, p_payment_method text, p_proof_url text)
 RETURNS TABLE(id uuid, reference_number text)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_ref text; v_id uuid; v_product record; v_term record; v_branch_country text; v_unit numeric; v_items jsonb;
BEGIN
  IF COALESCE(TRIM(p_first_name), '') = '' OR COALESCE(TRIM(p_last_name), '') = '' THEN RAISE EXCEPTION 'Name is required'; END IF;
  IF COALESCE(TRIM(p_email), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'A valid email is required'; END IF;
  IF p_payment_method NOT IN ('paynow', 'bank_transfer') THEN RAISE EXCEPTION 'Invalid payment method'; END IF;
  IF p_proof_url IS NULL OR TRIM(p_proof_url) = '' THEN RAISE EXCEPTION 'Proof of payment is required'; END IF;
  SELECT b.country INTO v_branch_country FROM public.branches b WHERE b.id = p_branch_id;
  IF v_branch_country IS NULL THEN RAISE EXCEPTION 'Invalid branch'; END IF;
  SELECT p.id, p.name INTO v_product FROM public.products p
  WHERE p.id = p_product_id AND p.is_active = true AND p.category_id = 'a416f120-4ec2-4826-8d37-375db3e002bc'::uuid;
  IF v_product.id IS NULL THEN RAISE EXCEPTION 'Invalid class package'; END IF;
  SELECT COALESCE(pr.price_override, p.base_price) INTO v_unit FROM public.products p
  LEFT JOIN public.price_rules pr ON pr.product_id = p.id AND pr.branch_id = p_branch_id AND pr.is_active = true
  WHERE p.id = p_product_id;
  IF p_term_id IS NOT NULL THEN
    SELECT t.id, t.name INTO v_term FROM public.term_calendars t WHERE t.id = p_term_id;
    v_unit := COALESCE(public._product_term_price(p_product_id, p_branch_id, p_term_id), v_unit);
  END IF;
  v_ref := 'FEE-' || to_char(now(), 'YYMMDD') || '-' || upper(substring(md5(random()::text) from 1 for 6));
  v_items := jsonb_build_array(jsonb_build_object('product_id', v_product.id, 'product_name', v_product.name, 'qty', 1,
    'unit_price', COALESCE(v_unit, 0), 'term_id', v_term.id, 'term_name', v_term.name,
    'contact_first_name', UPPER(TRIM(p_first_name)), 'contact_last_name', UPPER(TRIM(p_last_name)),
    'contact_email', LOWER(TRIM(p_email)), 'contact_dob', p_date_of_birth, 'source', 'public_fees'));
  INSERT INTO public.public_chat_payment_submissions (session_id, reference_number, branch_id, category, items, amount, payment_method, proof_url, matched_student_id, status, notes)
  VALUES (NULL, v_ref, p_branch_id, 'a416f120-4ec2-4826-8d37-375db3e002bc', v_items, p_amount, p_payment_method, p_proof_url, NULL, 'pending_verification',
    format('Public /fees submission by %s %s (%s)', UPPER(TRIM(p_first_name)), UPPER(TRIM(p_last_name)), LOWER(TRIM(p_email))))
  RETURNING public_chat_payment_submissions.id INTO v_id;
  RETURN QUERY SELECT v_id, v_ref;
END;
$function$;