CREATE INDEX IF NOT EXISTS payments_proof_url_idx ON public.payments(proof_of_payment_url) WHERE proof_of_payment_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS payments_scan_reference_idx ON public.payments((proof_scan_details->>'reference')) WHERE proof_scan_details->>'reference' IS NOT NULL;

CREATE OR REPLACE FUNCTION public._scan_transfer_ids(p_id uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT array_agg(q.id ORDER BY q.created_at,q.id) FROM payments p JOIN payments q ON q.id=p.id
 OR (nullif(p.proof_of_payment_url,'') IS NOT NULL AND q.proof_of_payment_url=p.proof_of_payment_url)
 OR (nullif(p.proof_scan_details->>'reference','') IS NOT NULL AND q.proof_scan_details->>'reference'=p.proof_scan_details->>'reference')
 WHERE p.id=p_id AND q.payment_method NOT IN ('credit','cash') AND coalesce(q.verification_status,'pending')<>'rejected';
$$;
REVOKE ALL ON FUNCTION public._scan_transfer_ids(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public._scan_overpayment_refresh(p_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ids uuid[]; owner payments%ROWTYPE; scanned numeric; allocated numeric; excess numeric; req invoice_action_requests%ROWTYPE; allocations jsonb; ref text;
BEGIN
 ids:=public._scan_transfer_ids(p_id);
 IF coalesce(array_length(ids,1),0)=0 THEN RETURN; END IF;
 SELECT * INTO owner FROM payments WHERE id=ids[1];
 -- Duplicate flags require staff review, never automatically create another credit request.
 IF EXISTS(SELECT 1 FROM payments WHERE id=ANY(ids) AND (proof_scan_status='duplicate' OR proof_scan_details ? 'duplicate_of')) THEN RETURN; END IF;
 SELECT max(proof_scan_amount),round(sum(amount),2) INTO scanned,allocated FROM payments WHERE id=ANY(ids);
 IF scanned IS NULL THEN RETURN; END IF;
 excess:=greatest(round(scanned-allocated,2),0);
 ref:='scan-over:'||owner.id;
 PERFORM pg_advisory_xact_lock(hashtextextended(ref,0));
 SELECT * INTO req FROM invoice_action_requests WHERE action_type='overpayment_credit'
 AND (request_data->>'ref'=ref OR request_data->>'payment_id'=ANY(ARRAY(SELECT x::text FROM unnest(ids) x))) ORDER BY created_at LIMIT 1;
 IF req.id IS NULL THEN
 -- Existing invoice-level requests may already account for the same excess.
 SELECT * INTO req FROM invoice_action_requests WHERE action_type='overpayment_credit' AND invoice_id=owner.invoice_id
 AND status IN ('pending','approved') AND (request_data->>'amount')::numeric=excess ORDER BY created_at LIMIT 1;
 END IF;
 IF excess>0 AND req.id IS NULL THEN
 PERFORM public._queue_overpayment(owner.invoice_id,excess,ref,'proof_scan','proof_scan');
 SELECT * INTO req FROM invoice_action_requests WHERE request_data->>'ref'=ref AND action_type='overpayment_credit';
 END IF;
 IF req.id IS NOT NULL AND req.status='pending' AND req.request_data->>'ref'=ref THEN
 IF excess=0 THEN
 UPDATE invoice_action_requests SET status='rejected',reviewed_by='proof_scan',reviewed_at=now(),rejection_reason='Transfer fully allocated to recorded payments' WHERE id=req.id RETURNING * INTO req;
 ELSE
 UPDATE invoice_action_requests SET request_data=request_data||jsonb_build_object('amount',excess,'payment_id',owner.id,'payment_ids',to_jsonb(ids),'proof_amount',scanned,'allocated_total',allocated,'recorded_amount',owner.amount,'reason','Payment proof exceeds the combined recorded transfer allocations') WHERE id=req.id RETURNING * INTO req;
 END IF;
 END IF;
 SELECT jsonb_agg(jsonb_build_object('invoice_id',i.id,'invoice_number',i.invoice_number,'amount',p.amount) ORDER BY p.created_at,p.id) INTO allocations FROM payments p JOIN invoices i ON i.id=p.invoice_id WHERE p.id=ANY(ids);
 UPDATE payments SET proof_scan_details=coalesce(proof_scan_details,'{}'::jsonb)||jsonb_build_object('shared_total',allocated,'group_total',allocated,'group_size',array_length(ids,1),'shared_allocations',allocations,'overpayment_amount',excess,'overpayment_request_id',req.id,'overpayment_status',req.status)
 WHERE id=ANY(ids) AND proof_scan_details IS DISTINCT FROM coalesce(proof_scan_details,'{}'::jsonb)||jsonb_build_object('shared_total',allocated,'group_total',allocated,'group_size',array_length(ids,1),'shared_allocations',allocations,'overpayment_amount',excess,'overpayment_request_id',req.id,'overpayment_status',req.status);
END; $$;
REVOKE ALL ON FUNCTION public._scan_overpayment_refresh(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public._scan_overpayment_trigger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF pg_trigger_depth()>1 THEN RETURN coalesce(NEW,OLD); END IF;
 IF TG_OP='DELETE' THEN
 IF nullif(OLD.proof_of_payment_url,'') IS NOT NULL THEN PERFORM public._scan_overpayment_refresh(id) FROM payments WHERE proof_of_payment_url=OLD.proof_of_payment_url LIMIT 1; END IF;
 ELSE PERFORM public._scan_overpayment_refresh(NEW.id); END IF;
 RETURN coalesce(NEW,OLD);
END; $$;
REVOKE ALL ON FUNCTION public._scan_overpayment_trigger() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER zz_scan_overpayment AFTER INSERT OR DELETE OR UPDATE OF proof_scan_amount,proof_scan_status,amount,verification_status,proof_of_payment_url ON public.payments FOR EACH ROW EXECUTE FUNCTION public._scan_overpayment_trigger();

CREATE OR REPLACE FUNCTION public.access_overpayment_requests(p_password text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE scope text:=public._access_scope(p_password);
BEGIN
 RETURN coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(public._overpayment_list()) x JOIN invoices i ON i.id=(x->>'invoice_id')::uuid WHERE public._scope_has(scope,i.branch_id)),'[]'::jsonb);
END; $$;
CREATE OR REPLACE FUNCTION public.access_overpayment_targets(p_password text,p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE scope text; branch text; targets jsonb;
BEGIN
 SELECT i.branch_id INTO branch FROM invoice_action_requests r JOIN invoices i ON i.id=r.invoice_id WHERE r.id=p_id AND r.action_type='overpayment_credit';
 scope:=public._access_branch_check(p_password,branch);
 targets:=public._overpayment_targets(p_id);
 RETURN jsonb_build_object('students',coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(targets->'students') x JOIN students s ON s.id=(x->>'id')::uuid WHERE public._scope_has(scope,s.branch_id)),'[]'::jsonb),'invoices',coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(targets->'invoices') x JOIN invoices i ON i.id=(x->>'id')::uuid WHERE public._scope_has(scope,i.branch_id)),'[]'::jsonb));
END; $$;
CREATE OR REPLACE FUNCTION public.access_overpayment_decide(p_password text,p_id uuid,p_action text,p_student_id uuid DEFAULT NULL,p_invoice_id uuid DEFAULT NULL,p_reason text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE scope text; branch text; targets jsonb; result jsonb; pid uuid;
BEGIN
 SELECT i.branch_id INTO branch FROM invoice_action_requests r JOIN invoices i ON i.id=r.invoice_id WHERE r.id=p_id AND r.action_type='overpayment_credit';
 scope:=public._access_branch_check(p_password,branch);
 targets:=public.access_overpayment_targets(p_password,p_id);
 IF p_action='credit' AND p_student_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(targets->'students') x WHERE x->>'id'=p_student_id::text) THEN RAISE EXCEPTION 'Target student is outside this family or branch scope'; END IF;
 IF p_action='invoice' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(targets->'invoices') x WHERE x->>'id'=p_invoice_id::text) THEN RAISE EXCEPTION 'Target invoice is outside this family or branch scope'; END IF;
 result:=public._overpayment_resolve(p_id,p_action,p_student_id,p_invoice_id,CASE WHEN scope='*' THEN 'access:all-branch' ELSE 'access:'||scope END,p_reason);
 SELECT (request_data->>'payment_id')::uuid INTO pid FROM invoice_action_requests WHERE id=p_id;
 IF pid IS NOT NULL THEN PERFORM public._scan_overpayment_refresh(pid); END IF;
 RETURN result;
END; $$;

CREATE OR REPLACE FUNCTION public._overpayment_list() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'invoice_id',r.invoice_id,'invoice_number',r.invoice_number,'student_id',coalesce((r.request_data->>'student_id')::uuid,i.student_id),'student_name',r.student_name,'amount',(r.request_data->>'amount')::numeric,'reason',r.request_data->>'reason','origin',r.request_data->>'origin','branch_name',b.name,'country',b.country,'invoice_total',i.total_amount,'paid_total',i.amount_paid,'proof_amount',(r.request_data->>'proof_amount')::numeric,'allocated_total',(r.request_data->>'allocated_total')::numeric,'recorded_amount',(r.request_data->>'recorded_amount')::numeric,'requested_by',r.requested_by_email,'created_at',r.created_at) ORDER BY r.created_at),'[]'::jsonb)
 FROM invoice_action_requests r LEFT JOIN invoices i ON i.id=r.invoice_id LEFT JOIN branches b ON b.id=i.branch_id WHERE r.action_type='overpayment_credit' AND r.status='pending';
$$;

-- Refresh payment status after any reviewer resolves a request, including the phone app.
CREATE OR REPLACE FUNCTION public._overpayment_review_refresh() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE pid uuid;
BEGIN
 IF NEW.action_type='overpayment_credit' AND NEW.status IS DISTINCT FROM OLD.status THEN
 pid:=(NEW.request_data->>'payment_id')::uuid;
 IF pid IS NOT NULL THEN PERFORM public._scan_overpayment_refresh(pid); END IF;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public._overpayment_review_refresh() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER scan_overpayment_review AFTER UPDATE OF status ON public.invoice_action_requests FOR EACH ROW EXECUTE FUNCTION public._overpayment_review_refresh();

-- Preserve the existing full-invoice and duplicate checks; shared transfers can tally at their combined allocation.
DO $patch$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public._auto_payment_tallies(public.payments)'::regprocedure) INTO d;
 d:=replace(d,'(p.proof_scan_amount IS NOT NULL AND round(p.proof_scan_amount * 100) = round(p.amount * 100))','(p.proof_scan_amount IS NOT NULL AND round(p.proof_scan_amount * 100) = round(coalesce((p.proof_scan_details->>''shared_total'')::numeric,p.amount) * 100))');
 d:=replace(d,'AND COALESCE(p.proof_scan_status, '''') <> ''duplicate''','AND coalesce((p.proof_scan_details->>''overpayment_amount'')::numeric,0)=0 AND NOT EXISTS (SELECT 1 FROM invoice_action_requests r WHERE r.action_type=''overpayment_credit'' AND r.status=''pending'' AND r.invoice_id=p.invoice_id) AND COALESCE(p.proof_scan_status, '''') <> ''duplicate''');
 EXECUTE d;
END $patch$;

-- Only review requests and scan annotations are backfilled; financial records are not changed.
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT id FROM payments WHERE proof_scan_amount IS NOT NULL AND payment_method NOT IN ('credit','cash') AND coalesce(verification_status,'pending')<>'rejected' AND created_at>='2026-10-01' ORDER BY created_at,id LOOP
 PERFORM public._scan_overpayment_refresh(r.id);
 END LOOP;
END; $$;