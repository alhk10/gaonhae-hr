ALTER TABLE public.competition_events ADD COLUMN coaching_pricing_mode text NOT NULL DEFAULT 'flat';
CREATE OR REPLACE FUNCTION public._competition_pricing_settings_validate() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE l jsonb; seen text[] := '{}'; k text;
BEGIN
 IF NEW.coaching_pricing_mode NOT IN ('flat','highest_category') THEN RAISE EXCEPTION 'Invalid coaching pricing mode'; END IF;
 IF NEW.coaching_pricing_mode='highest_category' THEN
  IF jsonb_typeof(NEW.extra_lines) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Categories are required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.extra_lines) x WHERE coalesce(x->>'kind','category')='category') THEN RAISE EXCEPTION 'Add at least one category'; END IF;
  FOR l IN SELECT * FROM jsonb_array_elements(NEW.extra_lines) LOOP
   k:=nullif(l->>'key','');
   IF k IS NULL OR k=ANY(seen) THEN RAISE EXCEPTION 'Each item needs a unique key'; END IF;
   seen:=array_append(seen,k);
   IF nullif(btrim(l->>'label'),'') IS NULL OR l->>'amount' IS NULL OR (l->>'amount')::numeric<0 OR round((l->>'amount')::numeric,2)<>(l->>'amount')::numeric THEN RAISE EXCEPTION 'Enter a name and a nonnegative entry fee to the cent'; END IF;
   IF coalesce(l->>'kind','category')='category' AND (l->>'coaching_amount' IS NULL OR (l->>'coaching_amount')::numeric<0 OR round((l->>'coaching_amount')::numeric,2)<>(l->>'coaching_amount')::numeric) THEN RAISE EXCEPTION 'Every category needs a nonnegative coaching fee to the cent'; END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER competition_pricing_settings_validate BEFORE INSERT OR UPDATE ON public.competition_events FOR EACH ROW EXECUTE FUNCTION public._competition_pricing_settings_validate();
CREATE FUNCTION public.get_public_competition_pricing_events() RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT to_jsonb(r)||jsonb_build_object('coaching_pricing_mode',e.coaching_pricing_mode) FROM public.get_public_competition_events() r JOIN public.competition_events e ON e.id=r.id ORDER BY r.display_order,r.name $$;
GRANT EXECUTE ON FUNCTION public.get_public_competition_pricing_events() TO anon,authenticated;
CREATE FUNCTION public.admin_save_competition_pricing_event(p_event jsonb,p_password text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid; mode text:=coalesce(p_event->>'coaching_pricing_mode','flat');
BEGIN
 PERFORM public._settings_guard(p_password,NULL,true);
 -- Existing upsert defaults to flat until the atomic update below validates the completed settings.
 IF nullif(p_event->>'id','') IS NOT NULL THEN
  UPDATE public.competition_events SET coaching_pricing_mode='flat' WHERE id=(p_event->>'id')::uuid;
 END IF;
 v_id:=public.admin_upsert_competition_event(nullif(p_event->>'id','')::uuid,p_event->>'name',coalesce((p_event->>'is_active')::boolean,true),coalesce((p_event->>'display_order')::integer,0),p_event->>'indemnity_clause',coalesce((p_event->>'require_indemnity_form')::boolean,false),coalesce((p_event->>'require_passport')::boolean,false),coalesce((p_event->>'require_photo')::boolean,false),p_event->>'coaching_label',coalesce((p_event->>'coaching_amount')::numeric,0),coalesce(p_event->'extra_lines','[]'),coalesce((p_event->>'coaching_required')::boolean,true),p_event->>'indemnity_template_url',p_event->>'indemnity_template_name',coalesce((p_event->>'require_grading_card')::boolean,false));
 UPDATE public.competition_events SET coaching_pricing_mode=mode,gst_inclusive=coalesce((p_event->>'gst_inclusive')::boolean,true),require_one_option=coalesce((p_event->>'require_one_option')::boolean,false),tshirt_size_enabled=coalesce((p_event->>'tshirt_size_enabled')::boolean,false),registration_deadline=nullif(p_event->>'registration_deadline','')::timestamptz,updated_at=now() WHERE id=v_id;
 RETURN v_id;
END $$;
GRANT EXECUTE ON FUNCTION public.admin_save_competition_pricing_event(jsonb,text) TO anon,authenticated;
CREATE FUNCTION public._competition_category_quote(p_lines jsonb,p_selected jsonb,p_coaching_required boolean,p_coaching_selected boolean,p_inclusive boolean,p_rate numeric) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE s jsonb; l jsonb; seen text[]:='{}'; k text; base numeric:=0; coaching numeric:=0; extras_gross numeric:=0; gross numeric; tax numeric; out_lines jsonb:='[]'; category_count integer:=0;
BEGIN
 IF jsonb_typeof(p_selected) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Select competition categories'; END IF;
 FOR s IN SELECT * FROM jsonb_array_elements(p_selected) LOOP
  k:=nullif(s->>'key','');
  IF k IS NULL OR k=ANY(seen) THEN RAISE EXCEPTION 'Unknown or repeated competition category'; END IF;
  SELECT x INTO l FROM jsonb_array_elements(p_lines) x WHERE x->>'key'=k;
  IF l IS NULL THEN RAISE EXCEPTION 'Unknown competition category'; END IF;
  seen:=array_append(seen,k);
  base:=base+(l->>'amount')::numeric;
  IF coalesce(l->>'kind','category')='category' THEN category_count:=category_count+1; coaching:=greatest(coaching,(l->>'coaching_amount')::numeric); END IF;
  gross:=round((l->>'amount')::numeric*CASE WHEN p_inclusive THEN 1 ELSE 1+p_rate END,2);
  extras_gross:=extras_gross+gross;
  out_lines:=out_lines||jsonb_build_array(jsonb_build_object('key',k,'label',l->>'label','kind',coalesce(l->>'kind','category'),'amount',gross)||CASE WHEN s ? 'weight_kg' THEN jsonb_build_object('weight_kg',s->'weight_kg') ELSE '{}'::jsonb END);
 END LOOP;
 IF category_count=0 THEN RAISE EXCEPTION 'Select at least one competition category'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_lines) x WHERE coalesce((x->>'required')::boolean,false) AND NOT coalesce(x->>'key','')=ANY(seen)) THEN RAISE EXCEPTION 'Select all compulsory items'; END IF;
 IF NOT p_coaching_required AND NOT p_coaching_selected THEN coaching:=0; END IF;
 base:=round(base+coaching,2);
 tax:=CASE WHEN p_inclusive THEN public._tax_floor(base-base/(1+p_rate)) ELSE public._tax_floor(base*p_rate) END;
 gross:=CASE WHEN p_inclusive THEN base ELSE base+tax END;
 RETURN jsonb_build_object('amount',gross,'amount_net',CASE WHEN p_inclusive THEN base-tax ELSE base END,'gst_amount',tax,'coaching_amount',gross-extras_gross,'extra_lines',out_lines);
END $$;
REVOKE ALL ON FUNCTION public._competition_category_quote(jsonb,jsonb,boolean,boolean,boolean,numeric) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public._competition_category_submission_validate() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ev public.competition_events; q jsonb; s jsonb; expected jsonb;
BEGIN
 SELECT * INTO ev FROM public.competition_events WHERE id=NEW.event_id FOR SHARE;
 IF ev.coaching_pricing_mode IS DISTINCT FROM 'highest_category' THEN RETURN NEW; END IF;
 IF NOT ev.is_active OR (ev.registration_deadline IS NOT NULL AND ev.registration_deadline<=now()) THEN RAISE EXCEPTION 'Registration for this competition has closed'; END IF;
 q:=public._competition_category_quote(ev.extra_lines,NEW.extra_lines,ev.coaching_required,coalesce(NEW.coaching_amount,0)>0,ev.gst_inclusive,public.gst_rate_for_branch(NEW.branch_id));
 IF NEW.amount IS DISTINCT FROM (q->>'amount')::numeric OR NEW.coaching_amount IS DISTINCT FROM (q->>'coaching_amount')::numeric THEN RAISE EXCEPTION 'Competition prices changed or do not match. Review the current categories and total before submitting again.'; END IF;
 FOR s IN SELECT * FROM jsonb_array_elements(NEW.extra_lines) LOOP
  SELECT x INTO expected FROM jsonb_array_elements(q->'extra_lines') x WHERE x->>'key'=s->>'key';
  IF (s->>'amount')::numeric IS DISTINCT FROM (expected->>'amount')::numeric THEN RAISE EXCEPTION 'Category price does not match. Review the current total.'; END IF;
 END LOOP;
 NEW.extra_lines:=q->'extra_lines'; NEW.coaching_label:=ev.coaching_label; NEW.amount_net:=(q->>'amount_net')::numeric; NEW.gst_amount:=(q->>'gst_amount')::numeric;
 RETURN NEW;
END $$;
CREATE TRIGGER aa_competition_category_submission_validate BEFORE INSERT ON public.competition_payment_submissions FOR EACH ROW EXECUTE FUNCTION public._competition_category_submission_validate();