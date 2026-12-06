CREATE OR REPLACE FUNCTION public.get_school_fee_payment_dates(p_ids uuid[])
RETURNS TABLE(id uuid, paid_at timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.id, p.created_at FROM payments p WHERE p.id = ANY(p_ids[1:2000]);
$$;
GRANT EXECUTE ON FUNCTION public.get_school_fee_payment_dates(uuid[]) TO anon, authenticated;