CREATE OR REPLACE FUNCTION public._term_teaching_weeks(p_term_id uuid)
RETURNS TABLE(wk int, wstart date, wend date) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH t AS (SELECT start_date s, end_date e, total_weeks tw FROM term_calendars WHERE id = p_term_id),
  m AS (SELECT gs::date mon FROM t, generate_series(date_trunc('week', t.s)::date, t.e, interval '7 days') gs),
  k AS (SELECT m.mon FROM m, t WHERE NOT EXISTS (SELECT 1 FROM term_breaks b WHERE b.term_id = p_term_id
          AND b.start_date <= GREATEST(m.mon, t.s) AND b.end_date >= LEAST(m.mon + 4, t.e))),
  n AS (SELECT row_number() OVER (ORDER BY mon)::int wk, mon wstart, mon + 6 wend FROM k)
  SELECT n.wk, n.wstart, n.wend FROM n, t WHERE t.tw IS NULL OR t.tw <= 0 OR n.wk <= t.tw ORDER BY n.wk;
$$;

CREATE OR REPLACE FUNCTION public._coverage_for(p_term_id uuid, p_start date, p_weeks int)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_first int; v_last int; v_s date; v_e date;
BEGIN
  IF p_term_id IS NULL OR p_start IS NULL THEN RETURN '{}'::jsonb; END IF;
  SELECT wk, wstart INTO v_first, v_s FROM _term_teaching_weeks(p_term_id) WHERE wend >= p_start ORDER BY wk LIMIT 1;
  IF v_first IS NULL THEN SELECT wk, wstart INTO v_first, v_s FROM _term_teaching_weeks(p_term_id) ORDER BY wk DESC LIMIT 1; END IF;
  IF v_first IS NULL THEN RETURN '{}'::jsonb; END IF;
  SELECT wk, wend INTO v_last, v_e FROM _term_teaching_weeks(p_term_id) WHERE wk <= v_first + GREATEST(1, COALESCE(p_weeks,1)) - 1 ORDER BY wk DESC LIMIT 1;
  RETURN jsonb_build_object('coverage_start', v_s, 'coverage_end', v_e, 'coverage_weeks', jsonb_build_array(v_first, v_last));
END $$;

CREATE OR REPLACE FUNCTION public._term_coverage_from(p_student_id uuid, p_term_id uuid)
RETURNS date LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t record; v_first date; v_late boolean;
BEGIN
  SELECT start_date, end_date INTO t FROM term_calendars WHERE id = p_term_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT MIN(i.issue_date) INTO v_first FROM invoices i
    JOIN invoice_items ii ON ii.invoice_id = i.id JOIN products p ON p.id = ii.product_id
    JOIN product_categories pc ON pc.id = p.category_id
    WHERE i.student_id = p_student_id AND pc.name = 'Classes' AND COALESCE(p.is_adhoc_lesson,false) = false
      AND coalesce(ii.metadata->>'term_id', p.term_id::text) = p_term_id::text AND i.status IN ('paid','verified');
  v_late := v_first IS NOT NULL AND v_first > t.start_date
    AND EXISTS (SELECT 1 FROM students s WHERE s.id = p_student_id AND s.created_at::date > t.start_date)
    AND NOT EXISTS (SELECT 1 FROM invoices i2 JOIN invoice_items ii2 ON ii2.invoice_id = i2.id
        JOIN products p2 ON p2.id = ii2.product_id JOIN product_categories pc2 ON pc2.id = p2.category_id
        WHERE i2.student_id = p_student_id AND pc2.name = 'Classes' AND i2.status IN ('paid','verified') AND i2.issue_date < t.start_date);
  RETURN CASE WHEN v_late THEN LEAST(v_first, t.end_date) ELSE t.start_date END;
END $$;

CREATE OR REPLACE FUNCTION public._term_class_lines(p_student_id uuid, p_term_id uuid)
RETURNS TABLE(item_id uuid, invoice_id uuid, status text, weeks int, cov_start date, cov_end date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT ii.id, i.id, lower(coalesce(i.status,'')),
    CASE WHEN ii.metadata->>'payment_plan' = 'four_weeks' THEN COALESCE(NULLIF(ii.metadata->>'weeks','')::int, 4)
         ELSE COALESCE(NULLIF(ii.metadata->>'weeks','')::int, CEIL(COALESCE(ii.quantity,0))::int) END,
    NULLIF(ii.metadata->>'coverage_start','')::date, NULLIF(ii.metadata->>'coverage_end','')::date
  FROM invoices i JOIN invoice_items ii ON ii.invoice_id = i.id
  JOIN products p ON p.id = ii.product_id JOIN product_categories pc ON pc.id = p.category_id
  WHERE i.student_id = p_student_id AND pc.name = 'Classes' AND COALESCE(p.is_adhoc_lesson,false) = false
    AND COALESCE((ii.metadata->>'refunded')::boolean, false) = false
    AND (coalesce(ii.metadata->>'term_id', p.term_id::text) = p_term_id::text
      OR (jsonb_typeof(ii.metadata->'valid_branch_ids') = 'array'
          AND EXISTS (SELECT 1 FROM term_calendars tt, term_calendars ot
                       WHERE tt.id = p_term_id AND ot.id::text = coalesce(ii.metadata->>'term_id', p.term_id::text)
                         AND ot.start_date = tt.start_date AND ii.metadata->'valid_branch_ids' ? tt.branch_id)));
$$;

CREATE OR REPLACE FUNCTION public.term_week_strip(p_student_id uuid, p_term_id uuid, p_exclude_invoice uuid DEFAULT NULL)
RETURNS TABLE(wk int, wstart date, wend date, paid boolean, booked boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_from int; v_lp int; v_lb int;
BEGIN
  SELECT w.wk INTO v_from FROM _term_teaching_weeks(p_term_id) w WHERE w.wend >= _term_coverage_from(p_student_id, p_term_id) ORDER BY w.wk LIMIT 1;
  v_from := COALESCE(v_from, 1);
  SELECT COALESCE(SUM(l.weeks) FILTER (WHERE l.status IN ('paid','verified')),0), COALESCE(SUM(l.weeks) FILTER (WHERE l.status NOT IN ('paid','verified')),0)
    INTO v_lp, v_lb FROM _term_class_lines(p_student_id, p_term_id) l
    WHERE l.cov_start IS NULL AND l.status NOT IN ('cancelled','void') AND l.invoice_id IS DISTINCT FROM p_exclude_invoice;
  RETURN QUERY
  SELECT w.wk, w.wstart, w.wend,
    (w.wk >= v_from AND w.wk < v_from + v_lp) OR EXISTS (SELECT 1 FROM _term_class_lines(p_student_id, p_term_id) l
       WHERE l.cov_start IS NOT NULL AND l.status IN ('paid','verified') AND l.invoice_id IS DISTINCT FROM p_exclude_invoice
         AND w.wstart >= l.cov_start AND w.wend <= COALESCE(l.cov_end, l.cov_start + 6)),
    (w.wk >= v_from + v_lp AND w.wk < v_from + v_lp + v_lb) OR EXISTS (SELECT 1 FROM _term_class_lines(p_student_id, p_term_id) l
       WHERE l.cov_start IS NOT NULL AND l.status NOT IN ('paid','verified','cancelled','void') AND l.invoice_id IS DISTINCT FROM p_exclude_invoice
         AND w.wstart >= l.cov_start AND w.wend <= COALESCE(l.cov_end, l.cov_start + 6))
  FROM _term_teaching_weeks(p_term_id) w ORDER BY w.wk;
END $$;
GRANT EXECUTE ON FUNCTION public.term_week_strip(uuid, uuid, uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public._invoice_item_set_coverage()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_term uuid; v_student uuid; v_weeks int; v_start date;
BEGIN
  v_term := NULLIF(NEW.metadata->>'term_id','')::uuid;
  IF v_term IS NULL OR NEW.metadata ? 'discount_kind' OR COALESCE(NEW.unit_price,0) < 0 THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM products p JOIN product_categories pc ON pc.id = p.category_id
                 WHERE p.id = NEW.product_id AND pc.name = 'Classes' AND COALESCE(p.is_adhoc_lesson,false) = false) THEN RETURN NEW; END IF;
  SELECT student_id INTO v_student FROM invoices WHERE id = NEW.invoice_id;
  IF v_student IS NULL THEN RETURN NEW; END IF;
  v_weeks := CASE WHEN NEW.metadata->>'payment_plan' = 'four_weeks' THEN COALESCE(NULLIF(NEW.metadata->>'weeks','')::int, 4)
                  ELSE COALESCE(NULLIF(NEW.metadata->>'weeks','')::int, CEIL(COALESCE(NEW.quantity,0))::int) END;
  IF v_weeks <= 0 THEN RETURN NEW; END IF;
  v_start := NULLIF(NEW.metadata->>'coverage_start','')::date;
  IF v_start IS NULL THEN
    SELECT s.wstart INTO v_start FROM term_week_strip(v_student, v_term, NULL) s WHERE NOT s.paid AND NOT s.booked ORDER BY s.wk LIMIT 1;
    IF v_start IS NULL THEN RETURN NEW; END IF;
  END IF;
  NEW.metadata := COALESCE(NEW.metadata,'{}'::jsonb) || public._coverage_for(v_term, v_start, v_weeks);
  RETURN NEW;
EXCEPTION WHEN others THEN RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS invoice_items_set_coverage ON public.invoice_items;
CREATE TRIGGER invoice_items_set_coverage BEFORE INSERT ON public.invoice_items FOR EACH ROW EXECUTE FUNCTION public._invoice_item_set_coverage();

CREATE OR REPLACE FUNCTION public._term_coverage(p_student_id uuid, p_term_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE t record; v_from date; v_req int; v_paid int; v_legacy int; v_until date; v_late boolean; v_today boolean; v_rmax date;
BEGIN
  SELECT start_date, end_date, COALESCE(total_weeks, GREATEST(1, CEIL((end_date - start_date + 1)::numeric / 7)::int)) tw
    INTO t FROM term_calendars WHERE id = p_term_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_from := public._term_coverage_from(p_student_id, p_term_id);
  v_late := v_from > t.start_date;
  v_req := GREATEST(1, LEAST(t.tw, CEIL((t.end_date - v_from + 1)::numeric / 7)::int));
  v_paid := public._term_paid_weeks(p_student_id, p_term_id);
  SELECT COALESCE(SUM(weeks) FILTER (WHERE cov_start IS NULL),0), MAX(cov_end),
         COALESCE(bool_or(CURRENT_DATE BETWEEN cov_start AND COALESCE(cov_end, cov_start + 6)), false)
    INTO v_legacy, v_rmax, v_today FROM _term_class_lines(p_student_id, p_term_id) WHERE status IN ('paid','verified');
  v_until := CASE WHEN v_paid <= 0 THEN NULL
                  WHEN v_paid >= v_req THEN t.end_date
                  WHEN v_legacy > 0 THEN GREATEST(LEAST(t.end_date, v_from + v_legacy * 7 - 1), v_rmax)
                  ELSE LEAST(t.end_date, v_rmax) END;
  v_today := v_paid > 0 AND (v_paid >= v_req OR v_today OR (v_legacy > 0 AND CURRENT_DATE <= LEAST(t.end_date, v_from + v_legacy * 7 - 1)));
  RETURN jsonb_build_object(
    'paid_weeks', v_paid, 'required_weeks', v_req, 'term_weeks', t.tw,
    'covered_from', v_from, 'covered_until', v_until, 'paid_today', v_today,
    'remaining_weeks', GREATEST(0, v_req - v_paid),
    'fully_paid', v_paid >= v_req, 'is_late_joiner', v_late,
    'grading_eligible', (v_late AND v_paid > 0) OR v_paid >= CEIL(t.tw * 0.5));
END $function$;

CREATE OR REPLACE FUNCTION public._term_payment_status(p_student_id uuid, p_term_id uuid)
 RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c jsonb; v_any boolean;
BEGIN
  IF p_term_id IS NULL THEN RETURN NULL; END IF;
  IF (SELECT is_employee FROM students WHERE id = p_student_id) THEN RETURN 'paid'; END IF;
  SELECT count(*) > 0 INTO v_any FROM invoices i
    JOIN invoice_items ii ON ii.invoice_id = i.id JOIN products p ON p.id = ii.product_id
    JOIN product_categories pc ON pc.id = p.category_id
    WHERE i.student_id = p_student_id AND pc.name = 'Classes'
      AND coalesce(ii.metadata->>'term_id', p.term_id::text) = p_term_id::text
      AND lower(coalesce(i.status,'')) NOT IN ('cancelled','void');
  IF NOT v_any THEN RETURN 'none'; END IF;
  c := public._term_coverage(p_student_id, p_term_id);
  IF COALESCE((c->>'paid_today')::boolean, false) THEN RETURN 'paid'; END IF;
  RETURN 'unpaid';
END $function$;

CREATE OR REPLACE FUNCTION public.access_invoice_set_coverage(p_password text, p_item_id uuid, p_start date, p_actor text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_scope text; v_inv invoices%ROWTYPE; v_item invoice_items%ROWTYPE; v_meta jsonb; v_new jsonb; v_weeks int;
BEGIN
  IF auth.uid() IS NOT NULL AND public.is_superadmin(auth.jwt()->>'email') THEN v_scope := '*';
  ELSE v_scope := _access_scope(p_password); END IF;
  IF v_scope IS NULL OR v_scope = '' THEN RAISE EXCEPTION 'Invalid password'; END IF;
  SELECT * INTO v_item FROM invoice_items WHERE id = p_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Line not found'; END IF;
  SELECT * INTO v_inv FROM invoices WHERE id = v_item.invoice_id;
  IF v_scope <> '*' AND NOT _scope_has(v_scope, v_inv.branch_id::text) AND NOT _scope_has(v_scope, COALESCE(v_inv.issued_at_branch, v_inv.branch_id)::text) THEN
    RAISE EXCEPTION 'Not your branch'; END IF;
  v_meta := COALESCE(v_item.metadata, '{}'::jsonb);
  IF NULLIF(v_meta->>'term_id','') IS NULL THEN RAISE EXCEPTION 'Line has no term'; END IF;
  v_weeks := CASE WHEN v_meta->>'payment_plan' = 'four_weeks' THEN COALESCE(NULLIF(v_meta->>'weeks','')::int, 4)
                  ELSE COALESCE(NULLIF(v_meta->>'weeks','')::int, CEIL(COALESCE(v_item.quantity,0))::int) END;
  v_new := CASE WHEN p_start IS NULL THEN v_meta - 'coverage_start' - 'coverage_end' - 'coverage_weeks'
                ELSE v_meta || public._coverage_for((v_meta->>'term_id')::uuid, p_start, v_weeks) END;
  UPDATE invoice_items SET metadata = v_new, updated_at = now() WHERE id = p_item_id;
  INSERT INTO invoice_change_logs (invoice_id, action, field_name, old_value, new_value, changes, changed_by_email)
  VALUES (v_inv.id, 'details_edit', 'weeks ' || COALESCE(v_item.description,''),
    jsonb_build_object('coverage_start', v_meta->'coverage_start', 'coverage_end', v_meta->'coverage_end')::text,
    jsonb_build_object('coverage_start', v_new->'coverage_start', 'coverage_end', v_new->'coverage_end')::text,
    jsonb_build_object('item_id', p_item_id, 'coverage_start', p_start),
    COALESCE(p_actor, CASE WHEN v_scope = '*' THEN 'all-branch access' ELSE 'branch access' END));
  UPDATE invoices SET updated_at = now() WHERE id = v_inv.id;
  RETURN jsonb_build_object('coverage_start', v_new->'coverage_start', 'coverage_end', v_new->'coverage_end');
END $$;
GRANT EXECUTE ON FUNCTION public.access_invoice_set_coverage(text, uuid, date, text) TO anon, authenticated, service_role;