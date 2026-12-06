SET lock_timeout = '10s';
ALTER TABLE public.invoice_action_requests DROP CONSTRAINT IF EXISTS invoice_action_requests_invoice_id_fkey;
ALTER TABLE public.invoice_action_requests ADD CONSTRAINT invoice_action_requests_invoice_id_fkey
  FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON DELETE SET NULL;
ALTER TABLE public.competition_payment_submissions DROP CONSTRAINT IF EXISTS competition_payment_submissions_matched_invoice_id_fkey;
ALTER TABLE public.competition_payment_submissions ADD CONSTRAINT competition_payment_submissions_matched_invoice_id_fkey
  FOREIGN KEY (matched_invoice_id) REFERENCES public.invoices(id) ON DELETE SET NULL;
ALTER TABLE public.seminar_payment_submissions DROP CONSTRAINT IF EXISTS seminar_payment_submissions_matched_invoice_id_fkey;
ALTER TABLE public.seminar_payment_submissions ADD CONSTRAINT seminar_payment_submissions_matched_invoice_id_fkey
  FOREIGN KEY (matched_invoice_id) REFERENCES public.invoices(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public._reject_pending_actions_on_invoice_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE invoice_action_requests SET status='rejected',
    reason = coalesce(reason,'') || CASE WHEN coalesce(reason,'')='' THEN '' ELSE ' · ' END || 'invoice deleted'
   WHERE invoice_id = OLD.id AND status='pending';
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public._reject_pending_actions_on_invoice_delete() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS trg_reject_actions_on_invoice_delete ON public.invoices;
CREATE TRIGGER trg_reject_actions_on_invoice_delete BEFORE DELETE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public._reject_pending_actions_on_invoice_delete();

CREATE OR REPLACE FUNCTION public.superadmin_delete_invoice(p_invoice_id uuid, p_refund boolean DEFAULT true)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_email text;
BEGIN
  SELECT email INTO v_email FROM auth.users WHERE id=auth.uid();
  IF v_email IS NULL OR NOT is_superadmin(v_email) THEN RAISE EXCEPTION 'Superadmin required'; END IF;
  RETURN _delete_invoice_with_refund(p_invoice_id, v_email, NULL, p_refund);
END $$;
REVOKE ALL ON FUNCTION public.superadmin_delete_invoice(uuid,boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_delete_invoice(uuid,boolean) TO authenticated;