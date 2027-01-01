DO $patch$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.access_bank_unmatch(text,uuid)'::regprocedure);
  n := replace(d, 'security_audit_log(action, details) VALUES (''bank_txn_unmatched''', 'security_audit_log(user_email, action, details) VALUES (''Staff (manual bank reconciliation)'', ''bank_txn_unmatched''');
  IF n = d THEN RAISE EXCEPTION 'unmatch not patched'; END IF;
  EXECUTE n;
END $patch$;