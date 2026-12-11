CREATE OR REPLACE FUNCTION public.access_notices_list(p_password text)
RETURNS SETOF public.notices LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._settings_guard(p_password, NULL, true);
  RETURN QUERY SELECT * FROM public.notices ORDER BY created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.access_notice_upsert(p_password text, p_row jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_branches text[];
BEGIN
  PERFORM public._settings_guard(p_password, NULL, true);
  IF coalesce(trim(p_row->>'subject'),'') = '' THEN RAISE EXCEPTION 'Subject is required'; END IF;
  v_branches := CASE WHEN jsonb_typeof(p_row->'target_branches') = 'array' AND jsonb_array_length(p_row->'target_branches') > 0
    THEN ARRAY(SELECT jsonb_array_elements_text(p_row->'target_branches')) ELSE NULL END;
  v_id := nullif(p_row->>'id','')::uuid;
  IF v_id IS NULL THEN
    INSERT INTO public.notices(subject, content, image_url, attachment_url, attachment_name, link, delete_on,
      target_branches, payment_product_id, payment_variant, payment_amount, is_active, created_by_email)
    VALUES (trim(p_row->>'subject'), p_row->>'content', nullif(p_row->>'image_url',''), nullif(p_row->>'attachment_url',''),
      nullif(p_row->>'attachment_name',''), nullif(p_row->>'link',''), nullif(p_row->>'delete_on','')::date, v_branches,
      nullif(p_row->>'payment_product_id',''), nullif(p_row->>'payment_variant',''), nullif(p_row->>'payment_amount','')::numeric,
      true, 'access:all-branch')
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.notices SET subject = trim(p_row->>'subject'), content = p_row->>'content',
      image_url = nullif(p_row->>'image_url',''), attachment_url = nullif(p_row->>'attachment_url',''),
      attachment_name = nullif(p_row->>'attachment_name',''), link = nullif(p_row->>'link',''),
      delete_on = nullif(p_row->>'delete_on','')::date, target_branches = v_branches,
      payment_product_id = nullif(p_row->>'payment_product_id',''), payment_variant = nullif(p_row->>'payment_variant',''),
      payment_amount = nullif(p_row->>'payment_amount','')::numeric, updated_at = now()
    WHERE id = v_id;
  END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_notice_set_active(p_password text, p_id uuid, p_active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._settings_guard(p_password, NULL, true);
  UPDATE public.notices SET is_active = p_active, updated_at = now() WHERE id = p_id;
END $$;

CREATE OR REPLACE FUNCTION public.access_notice_delete(p_password text, p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._settings_guard(p_password, NULL, true);
  DELETE FROM public.notices WHERE id = p_id;
END $$;

CREATE OR REPLACE FUNCTION public.get_public_notices(p_branch_id text)
RETURNS TABLE(id uuid, subject text, content text, image_url text, attachment_url text, attachment_name text, link text,
  payment_product_id text, payment_variant text, payment_amount numeric, product_name text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT n.id, n.subject, n.content, n.image_url, n.attachment_url, n.attachment_name, n.link,
    n.payment_product_id, n.payment_variant, n.payment_amount, p.name, n.created_at
  FROM public.notices n LEFT JOIN public.products p ON p.id::text = n.payment_product_id
  WHERE n.is_active AND (n.delete_on IS NULL OR n.delete_on >= (now() AT TIME ZONE 'Asia/Singapore')::date)
    AND (n.target_branches IS NULL OR cardinality(n.target_branches) = 0 OR p_branch_id = ANY(n.target_branches))
  ORDER BY n.created_at DESC LIMIT 20
$$;

GRANT EXECUTE ON FUNCTION public.access_notices_list(text), public.access_notice_upsert(text, jsonb),
  public.access_notice_set_active(text, uuid, boolean), public.access_notice_delete(text, uuid),
  public.get_public_notices(text) TO anon, authenticated;