CREATE INDEX IF NOT EXISTS payments_scan_time_idx ON public.payments((proof_scan_details->>'paid_at')) WHERE proof_scan_details->>'paid_at' IS NOT NULL;
CREATE OR REPLACE FUNCTION public._scan_transfer_ids(p_id uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT array_agg(q.id ORDER BY q.created_at,q.id) FROM payments p JOIN payments q ON q.id=p.id
 OR (nullif(p.proof_of_payment_url,'') IS NOT NULL AND q.proof_of_payment_url=p.proof_of_payment_url)
 OR (nullif(p.proof_scan_details->>'reference','') IS NOT NULL AND q.proof_scan_details->>'reference'=p.proof_scan_details->>'reference'
 AND coalesce(q.proof_scan_details->>'paid_at','')=coalesce(p.proof_scan_details->>'paid_at','')
 AND q.proof_scan_amount=p.proof_scan_amount)
 OR (nullif(p.proof_scan_details->>'reference','') IS NULL AND nullif(q.proof_scan_details->>'reference','') IS NULL
 AND length(p.proof_scan_details->>'paid_at')>10 AND p.proof_scan_details->>'paid_at'=q.proof_scan_details->>'paid_at'
 AND nullif(p.proof_scan_details->>'recipient','') IS NOT NULL AND p.proof_scan_details->>'recipient'=q.proof_scan_details->>'recipient'
 AND p.proof_scan_details->>'currency'=q.proof_scan_details->>'currency' AND p.proof_scan_amount=q.proof_scan_amount
 AND EXISTS(SELECT 1 FROM invoices a JOIN students s ON s.id=a.student_id JOIN invoices b ON b.id=q.invoice_id JOIN students t ON t.id=b.student_id WHERE a.id=p.invoice_id AND (s.id=t.id OR (nullif(lower(trim(s.email)),'') IS NOT NULL AND lower(trim(s.email))=lower(trim(t.email))) OR (nullif(s.phone,'') IS NOT NULL AND s.phone=t.phone))))
 WHERE p.id=p_id AND q.payment_method NOT IN ('credit','cash') AND coalesce(q.verification_status,'pending')<>'rejected';
$$;
DO $patch$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public._scan_overpayment_refresh(uuid)'::regprocedure) INTO d;
 d:=replace(d,'IF excess>0 AND req.id IS NULL THEN','IF excess=0 THEN\n UPDATE invoice_action_requests SET status=''rejected'',reviewed_by=''proof_scan'',reviewed_at=now(),rejection_reason=''Transfer fully allocated to recorded payments'' WHERE action_type=''overpayment_credit'' AND status=''pending'' AND request_data->>''ref'' LIKE ''scan-over:%'' AND request_data->>''payment_id''=ANY(ARRAY(SELECT x::text FROM unnest(ids) x));\n END IF;\n IF excess>0 AND req.id IS NULL THEN');
 d:=replace(d, E'\\n', E'\n');
 EXECUTE d;
END $patch$;
CREATE OR REPLACE FUNCTION public._auto_payment_tallies(p payments) RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM invoices i WHERE i.id=p.invoice_id AND round(coalesce(i.balance_due,0)*100)=0
 AND round((SELECT coalesce(sum(public._payment_counted_amount(q)),0) FROM payments q WHERE q.invoice_id=i.id AND coalesce(q.verification_status,'pending')<>'rejected')*100)=round(coalesce(i.total_amount,0)*100)
 AND NOT EXISTS(SELECT 1 FROM payments q WHERE q.invoice_id=i.id AND coalesce(q.verification_status,'pending')='pending'))
 AND ( (p.proof_scan_amount IS NOT NULL AND round(p.proof_scan_amount*100)=round(coalesce((p.proof_scan_details->>'shared_total')::numeric,p.amount)*100))
 OR (p.payment_method='credit' AND p.proof_of_payment_url IS NULL AND p.proof_scan_amount IS NULL AND NOT EXISTS(SELECT 1 FROM payments q WHERE q.invoice_id=p.invoice_id AND q.id<>p.id AND coalesce(q.verification_status,'pending')<>'rejected' AND q.payment_method IS DISTINCT FROM 'credit' AND (q.proof_scan_amount IS NULL OR round(q.proof_scan_amount*100)<>round(coalesce((q.proof_scan_details->>'shared_total')::numeric,q.amount)*100)))))
 AND coalesce((p.proof_scan_details->>'overpayment_amount')::numeric,0)=0
 AND NOT EXISTS(SELECT 1 FROM invoice_action_requests r WHERE r.action_type='overpayment_credit' AND r.status='pending' AND r.invoice_id=p.invoice_id)
 AND coalesce(p.proof_scan_status,'')<>'duplicate' AND NOT coalesce(p.proof_scan_details ? 'duplicate_of',false)
 AND NOT EXISTS(SELECT 1 FROM payments o WHERE o.id<>p.id AND coalesce(o.verification_status,'pending')<>'rejected'
 AND nullif(p.proof_scan_details->>'reference','') IS NOT NULL AND o.proof_scan_details->>'reference'=p.proof_scan_details->>'reference'
 AND NOT (o.id=ANY(public._scan_transfer_ids(p.id))))
 AND (public._payment_duplicate_of(p.id,p.amount,p.proof_scan_details) IS NULL OR (coalesce((p.proof_scan_details->>'group_size')::int,1)>1 AND round(p.proof_scan_amount*100)=round((p.proof_scan_details->>'shared_total')::numeric*100)));
$$;
DO $$ DECLARE r record; BEGIN FOR r IN SELECT id FROM payments WHERE proof_scan_amount IS NOT NULL AND payment_method NOT IN ('credit','cash') AND coalesce(verification_status,'pending')<>'rejected' AND created_at>='2026-10-01' ORDER BY created_at,id LOOP PERFORM public._scan_overpayment_refresh(r.id); END LOOP; END; $$;