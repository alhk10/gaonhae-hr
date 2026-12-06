CREATE OR REPLACE FUNCTION public._reject_pending_actions_on_invoice_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE invoice_action_requests SET status='rejected', reviewed_at=now(),
    reviewed_by=coalesce(reviewed_by,'system'), rejection_reason='invoice deleted',
    invoice_number=coalesce(invoice_number, OLD.invoice_number)
   WHERE invoice_id = OLD.id AND status='pending';
  UPDATE invoice_action_requests SET invoice_number=OLD.invoice_number WHERE invoice_id=OLD.id AND invoice_number IS NULL;
  RETURN OLD;
END $$;