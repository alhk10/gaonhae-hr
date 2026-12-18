REVOKE EXECUTE ON FUNCTION public.public_set_guards_collected(uuid,boolean,text,timestamptz,text) FROM PUBLIC,anon,authenticated;
DO $patch$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.public_collect_guards_items(uuid,boolean,text,timestamptz,text,text[],text)'::regprocedure);
 d:=replace(d,'IF NOT p_collected THEN records:',E'IF r.collected AND records = \'{}\'::jsonb THEN\n FOREACH k IN ARRAY keys LOOP records:=records||jsonb_build_object(k,jsonb_build_object(\'at\',r.collected_at,\'by\',r.collected_by,\'signature\',r.collected_signature_url)); END LOOP;\n END IF;\n IF NOT p_collected THEN records:');
 EXECUTE d;
END $patch$;
DO $trial$ DECLARE r guards_purchases%ROWTYPE; out jsonb; x text[]; invalid_blocked boolean:=false; BEGIN
 BEGIN
 INSERT INTO superadmin_users(employee_email,employee_name,created_by) VALUES ('collection-rollback-test@invalid.example','COLLECTION TEST','rollback');
 PERFORM set_config('request.jwt.claims','{"email":"collection-rollback-test@invalid.example"}',true);
 SELECT * INTO r FROM guards_purchases WHERE NOT collected AND sale_status='verified' AND cardinality(_guards_collection_keys(items))>=2 LIMIT 1;
 IF r.id IS NULL THEN RAISE EXCEPTION 'No multi-item verified fixture'; END IF;
 x:=_guards_collection_keys(r.items);
 BEGIN PERFORM public_collect_guards_items(r.id,true,'rollback',now(),NULL,ARRAY['invalid']); EXCEPTION WHEN OTHERS THEN invalid_blocked:=true; END;
 IF NOT invalid_blocked THEN RAISE EXCEPTION 'Invalid item accepted'; END IF;
 out:=public_collect_guards_items(r.id,true,'rollback',now(),NULL,ARRAY[x[1]]);
 IF (out->>'collected')::boolean OR NOT (out->'collected_items' ? x[1]) THEN RAISE EXCEPTION 'Partial collection failed'; END IF;
 out:=public_collect_guards_items(r.id,true,'rollback',now(),NULL,x);
 IF NOT (out->>'collected')::boolean OR NOT (out->>'completed_now')::boolean THEN RAISE EXCEPTION 'Final collection failed'; END IF;
 out:=public_collect_guards_items(r.id,true,'rollback',now(),NULL,x);
 IF (out->>'completed_now')::boolean THEN RAISE EXCEPTION 'Retry repeated completion'; END IF;
 out:=public_collect_guards_items(r.id,false,'rollback');
 IF (out->>'collected')::boolean OR out->'collected_items'<>'{}'::jsonb THEN RAISE EXCEPTION 'Uncollect failed'; END IF;
 RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback collection trial passed';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'PASS invalid keys, partial collection, final collection, retry and uncollect (rolled back)'; END;
END $trial$;