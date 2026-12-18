ALTER TABLE public.guards_purchases ADD COLUMN collected_items jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE OR REPLACE FUNCTION public._guards_collection_keys(p_items jsonb) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT coalesce(array_agg(k ORDER BY n,c),'{}'::text[]) FROM (
 SELECT n,c,CASE WHEN component IS NULL THEN coalesce(nullif(it->>'key',''),'item:'||(n-1)::text) ELSE coalesce(nullif(it->>'key',''),(n-1)::text)||':'||component END k
 FROM jsonb_array_elements(p_items) WITH ORDINALITY a(it,n)
 CROSS JOIN LATERAL unnest(CASE WHEN it->>'key'='adidas_set' THEN ARRAY['3c293381-8020-4124-bef5-9808eaf157f3','a403769f-946a-48f2-b0ab-6dc945c4b853'] WHEN it->>'key'='gaonhae_set' THEN ARRAY['bf2a6538-ac60-43d7-9184-58b926730dc5','99a35472-5ca9-4003-abe1-fae49e4252ec','gaonhae_groin'] WHEN coalesce((it->>'requires_size')::boolean,false) OR coalesce((it->>'requires_color')::boolean,false) THEN ARRAY[coalesce(it->>'product_id',it->>'key')] ELSE ARRAY[NULL::text] END) WITH ORDINALITY b(component,c)
 ) s;
$$;
REVOKE ALL ON FUNCTION public._guards_collection_keys(jsonb) FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.public_collect_guards_items(p_id uuid,p_collected boolean,p_by text,p_collected_at timestamptz DEFAULT NULL,p_signature_url text DEFAULT NULL,p_item_keys text[] DEFAULT NULL,p_password text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r guards_purchases%ROWTYPE; keys text[]; chosen text[]; k text; records jsonb; done boolean; was_done boolean; at_time timestamptz:=coalesce(p_collected_at,now());
BEGIN
 SELECT * INTO r FROM guards_purchases WHERE id=p_id FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Purchase not found'; END IF;
 PERFORM _settings_guard(p_password,r.branch_id,false);
 keys:=_guards_collection_keys(r.items); records:=r.collected_items; was_done:=r.collected;
 IF NOT p_collected THEN records:='{}'; done:=false;
 ELSE
 IF r.sale_status<>'verified' THEN RAISE EXCEPTION 'Only verified orders can be collected'; END IF;
 chosen:=coalesce(p_item_keys,keys);
 IF cardinality(chosen)=0 OR cardinality(keys)=0 THEN RAISE EXCEPTION 'Select at least one item to collect'; END IF;
 FOREACH k IN ARRAY chosen LOOP
 IF NOT (k=ANY(keys)) THEN RAISE EXCEPTION 'Order items changed. Reopen collection'; END IF;
 IF NOT records ? k THEN records:=records||jsonb_build_object(k,jsonb_build_object('at',at_time,'by',p_by,'signature',p_signature_url)); END IF;
 END LOOP;
 SELECT bool_and(records ? x) INTO done FROM unnest(keys) x;
 END IF;
 UPDATE guards_purchases SET collected_items=records,collected=done,
 collected_at=CASE WHEN done THEN coalesce(r.collected_at,at_time) END,
 collected_by=CASE WHEN done THEN coalesce(r.collected_by,p_by) END,
 collected_signature_url=CASE WHEN done THEN coalesce(p_signature_url,r.collected_signature_url) END
 WHERE id=p_id RETURNING * INTO r;
 RETURN jsonb_build_object('email',r.email,'first_name',r.first_name,'reference_number',r.reference_number,'collected',r.collected,'collected_at',r.collected_at,'collected_by',r.collected_by,'completed_now',done AND NOT was_done,'collected_items',(SELECT coalesce(jsonb_object_agg(key,value-'signature'),'{}') FROM jsonb_each(records)));
END $$;
REVOKE ALL ON FUNCTION public.public_collect_guards_items(uuid,boolean,text,timestamptz,text,text[],text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_collect_guards_items(uuid,boolean,text,timestamptz,text,text[],text) TO anon,authenticated,service_role;
CREATE FUNCTION public.get_guards_collection_signature(p_id uuid,p_password text DEFAULT NULL) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r guards_purchases%ROWTYPE;
BEGIN SELECT * INTO r FROM guards_purchases WHERE id=p_id; IF r.id IS NULL THEN RETURN NULL; END IF; PERFORM _settings_guard(p_password,r.branch_id,false); RETURN r.collected_signature_url; END $$;
REVOKE ALL ON FUNCTION public.get_guards_collection_signature(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_guards_collection_signature(uuid,text) TO anon,authenticated,service_role;
DO $patch$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.get_public_guards_purchase_list()'::regprocedure);
 d:=replace(d,'invoice_balance numeric)','invoice_balance numeric, collected_items jsonb, has_signature boolean)');
 d:=replace(d,'gp.collected_signature_url,','NULL::text,');
 d:=replace(d,'i.balance_due','i.balance_due, (SELECT coalesce(jsonb_object_agg(key,value-''signature''),''{}''::jsonb) FROM jsonb_each(gp.collected_items)), gp.collected_signature_url IS NOT NULL');
 -- Synthetic invoice-only rows have no persisted collection record.
 d:=replace(d,'i.balance_due, (SELECT coalesce(jsonb_object_agg(key,value-''signature''),''{}''::jsonb) FROM jsonb_each(gp.collected_items)), gp.collected_signature_url IS NOT NULL\n  FROM public.invoices i','i.balance_due, ''{}''::jsonb, false\n  FROM public.invoices i');
 -- Use actual newline rather than an escaped literal.
 d:=replace(d,E'i.balance_due, (SELECT coalesce(jsonb_object_agg(key,value-\'signature\'),\'{}\'::jsonb) FROM jsonb_each(gp.collected_items)), gp.collected_signature_url IS NOT NULL\n  FROM public.invoices i',E'i.balance_due, \'{}\'::jsonb, false\n  FROM public.invoices i');
 DROP FUNCTION public.get_public_guards_purchase_list(); EXECUTE d;
END $patch$;
GRANT EXECUTE ON FUNCTION public.get_public_guards_purchase_list() TO anon,authenticated,service_role;