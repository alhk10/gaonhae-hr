ALTER TABLE public.invoice_deletion_requests ADD COLUMN student_id uuid, ADD COLUMN student_name text;
CREATE OR REPLACE FUNCTION public.invoice_deletion_request_details() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE i invoices%ROWTYPE; n text;
BEGIN
 SELECT * INTO i FROM invoices WHERE id=NEW.invoice_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
 SELECT coalesce(nullif(trim(concat_ws(' ',first_name,last_name)),''),nullif(display_name,'')) INTO n FROM students WHERE id=i.student_id;
 NEW.student_id:=i.student_id; NEW.student_name:=coalesce(n,nullif(i.customer_name,''));
 NEW.invoice_number:=i.invoice_number; NEW.invoice_total:=i.total_amount;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.invoice_deletion_request_details() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_invoice_deletion_request_details BEFORE INSERT ON public.invoice_deletion_requests FOR EACH ROW EXECUTE FUNCTION public.invoice_deletion_request_details();
UPDATE public.invoice_deletion_requests d SET student_id=i.student_id, student_name=coalesce(nullif(trim(concat_ws(' ',s.first_name,s.last_name)),''),nullif(s.display_name,''),nullif(i.customer_name,'')), invoice_number=i.invoice_number, invoice_total=i.total_amount FROM public.invoices i LEFT JOIN public.students s ON s.id=i.student_id WHERE d.invoice_id=i.id;
CREATE OR REPLACE FUNCTION public._reject_pending_actions_on_invoice_delete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n text;
BEGIN
 SELECT coalesce(nullif(trim(concat_ws(' ',first_name,last_name)),''),nullif(display_name,'')) INTO n FROM students WHERE id=OLD.student_id;
 n:=coalesce(n,nullif(OLD.customer_name,''));
 UPDATE invoice_action_requests SET status='rejected', reviewed_at=now(), reviewed_by=coalesce(reviewed_by,'system'), rejection_reason='invoice deleted', invoice_number=coalesce(invoice_number,OLD.invoice_number), student_name=coalesce(nullif(student_name,''),n) WHERE invoice_id=OLD.id AND status='pending';
 UPDATE invoice_action_requests SET invoice_number=OLD.invoice_number WHERE invoice_id=OLD.id AND invoice_number IS NULL;
 UPDATE invoice_deletion_requests SET invoice_number=OLD.invoice_number, invoice_total=OLD.total_amount,student_id=OLD.student_id,student_name=coalesce(n,student_name),status=CASE WHEN status='pending' THEN 'superseded' ELSE status END,reviewed_by=CASE WHEN status='pending' THEN 'system: invoice deleted' ELSE reviewed_by END,reviewed_at=CASE WHEN status='pending' THEN now() ELSE reviewed_at END WHERE invoice_id=OLD.id;
 RETURN OLD;
END $$;
UPDATE public.invoice_deletion_requests SET status='superseded',reviewed_by='system: invoice deleted',reviewed_at=now(),reason=coalesce(reason,'')||' — Invoice already deleted outside approval; Balmoral direct draft deletions occurred after this request. Original invoice identity was not saved.' WHERE id='4a26cce0-8d58-4fec-a141-56a6ac79d752' AND status='pending' AND invoice_id IS NULL;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.access_pending_approvals(text)'::regprocedure) INTO d;
 d:=replace(d,'''invoice_number'', i.invoice_number','''invoice_number'', coalesce(i.invoice_number, d.invoice_number)');
 -- Only the deletion object uses alias d; edits use alias r.
 d:=replace(d,'''student_id'', i.student_id, ''student_name'', trim(coalesce(s.first_name,'''')||'' ''||coalesce(s.last_name,'''')),','''student_id'', coalesce(i.student_id,d.student_id), ''student_name'', coalesce(nullif(trim(concat_ws('' '',s.first_name,s.last_name)),''''),nullif(s.display_name,''''),nullif(i.customer_name,''''),d.student_name),');
 d:=replace(d,'''total'', i.total_amount,','''total'', coalesce(i.total_amount,d.invoice_total),');
 -- Undo accidental alias change in edits (not the deletion object).
 d:=replace(d,'''id'', r.id, ''invoice_id'', r.invoice_id, ''invoice_number'', coalesce(i.invoice_number, d.invoice_number)', '''id'', r.id, ''invoice_id'', r.invoice_id, ''invoice_number'', coalesce(i.invoice_number,r.invoice_number)');
 d:=replace(d,'coalesce(nullif(r.student_name,''''), trim(coalesce(s.first_name,'''')||'' ''||coalesce(s.last_name,'''')))','coalesce(nullif(trim(concat_ws('' '',s.first_name,s.last_name)),''''),nullif(s.display_name,''''),nullif(i.customer_name,''''),nullif(r.student_name,''''))');
 EXECUTE d;
 SELECT pg_get_functiondef('public.access_deletion_approvals(text)'::regprocedure) INTO d;
 IF position('''invoice_id'',x.invoice_id' in d)=0 THEN RAISE EXCEPTION 'Unexpected deletion approvals definition'; END IF;
 d:=replace(d,'''invoice_id'',x.invoice_id','''invoice_id'',i.id');
 EXECUTE d;
END $$;
-- Preserve signatures' original callers and access checks; append an additive result field.
DO $$ DECLARE defs text[]; d text; BEGIN
 SELECT array_agg(pg_get_functiondef(oid) ORDER BY proname) INTO defs FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('_payment_shortage_rows','access_list_payment_shortages','admin_list_payment_shortages');
 DROP FUNCTION public.access_list_payment_shortages(text);
 DROP FUNCTION public.admin_list_payment_shortages();
 DROP FUNCTION public._payment_shortage_rows();
 FOREACH d IN ARRAY defs LOOP
 d:=replace(d,'created_at timestamp with time zone)','created_at timestamp with time zone, student_id uuid)');
 d:=replace(d,'p.proof_of_payment_url, p.created_at','p.proof_of_payment_url, p.created_at, i.student_id');
 EXECUTE d;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public._payment_shortage_rows() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public._payment_shortage_rows() TO service_role;
REVOKE ALL ON FUNCTION public.access_list_payment_shortages(text),public.admin_list_payment_shortages() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.access_list_payment_shortages(text) TO anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_list_payment_shortages() TO authenticated,service_role;