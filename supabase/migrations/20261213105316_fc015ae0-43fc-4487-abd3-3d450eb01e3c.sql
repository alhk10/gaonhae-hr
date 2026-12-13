DO $$
DECLARE d text; a text := ' - coalesce((SELECT sum(c.amount) FROM student_credits c JOIN invoice_items x ON x.id::text=c.reference_id WHERE x.invoice_id=inv.id AND c.type=''item_refund''),0)';
BEGIN
  SELECT pg_get_functiondef('public._refund_line_item(uuid,text,integer,text)'::regprocedure) INTO d;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'cap anchor missing in _refund_line_item'; END IF;
  -- The invoice total already comes down with every earlier refund, so it is the remaining limit by itself.
  d := replace(d, a, '');
  EXECUTE d;
END $$;

COMMENT ON FUNCTION public.admin_refund_line_items(uuid[], text, jsonb) IS
  'Intentional linter 0029: callable by signed-in users, refuses anyone who is not a superadmin (is_superadmin on the JWT email). SECURITY DEFINER so line refunds, credits and invoice totals change in one transaction via the revoked _refund_line_items.';