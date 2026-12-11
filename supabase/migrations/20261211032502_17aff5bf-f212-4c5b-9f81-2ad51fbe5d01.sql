ALTER TABLE public.notices ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
UPDATE public.notices n SET sort_order = r.rn FROM (SELECT id, row_number() OVER (ORDER BY created_at DESC) rn FROM public.notices) r WHERE r.id = n.id;

CREATE OR REPLACE FUNCTION public._notices_new_first() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.sort_order := coalesce((SELECT min(sort_order) FROM public.notices), 1) - 1; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS notices_new_first ON public.notices;
CREATE TRIGGER notices_new_first BEFORE INSERT ON public.notices FOR EACH ROW EXECUTE FUNCTION public._notices_new_first();

CREATE OR REPLACE FUNCTION public.access_notices_list(p_password text)
RETURNS SETOF public.notices LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._settings_guard(p_password, NULL, true);
  RETURN QUERY SELECT * FROM public.notices ORDER BY sort_order, created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.access_notice_reorder(p_password text, p_ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._settings_guard(p_password, NULL, true);
  UPDATE public.notices n SET sort_order = t.ord FROM unnest(p_ids) WITH ORDINALITY t(id, ord) WHERE n.id = t.id;
END $$;
GRANT EXECUTE ON FUNCTION public.access_notice_reorder(text, uuid[]) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_public_notices(p_branch_id text)
RETURNS TABLE(id uuid, subject text, content text, image_url text, attachment_url text, attachment_name text, link text,
  payment_product_id text, payment_variant text, payment_amount numeric, product_name text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT n.id, n.subject, n.content, n.image_url, n.attachment_url, n.attachment_name, n.link,
    n.payment_product_id, n.payment_variant, n.payment_amount, p.name, n.created_at
  FROM public.notices n LEFT JOIN public.products p ON p.id::text = n.payment_product_id
  WHERE n.is_active AND (n.delete_on IS NULL OR n.delete_on >= (now() AT TIME ZONE 'Asia/Singapore')::date)
    AND (n.target_branches IS NULL OR cardinality(n.target_branches) = 0 OR p_branch_id = ANY(n.target_branches))
  ORDER BY n.sort_order, n.created_at DESC LIMIT 20
$$;