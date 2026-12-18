CREATE OR REPLACE FUNCTION public._report_month(p_start date, p_week integer)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT (date_trunc('month',p_start)::date + ((greatest(p_week,1)-1)/4)*interval '1 month')::date;
$$;
CREATE OR REPLACE FUNCTION public._report_cents(p_total bigint,p_before numeric,p_after numeric,p_weight numeric)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN p_weight>0 THEN floor(p_total*p_after/p_weight)::bigint-floor(p_total*p_before/p_weight)::bigint ELSE 0::bigint END;
$$;
CREATE OR REPLACE FUNCTION public._access_report_rows(p_from date,p_to date,p_branch text DEFAULT NULL,p_search text DEFAULT '')
RETURNS TABLE(category text,group_key text,group_label text,item_key text,item_label text,item_id uuid,invoice_id uuid,invoice_number text,student_id uuid,student_name text,branch_id text,branch_name text,currency text,report_date date,held_date date,quantity numeric,amount numeric,credit numeric,pending numeric,refund numeric,review text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH inv AS MATERIALIZED (
 SELECT i.*,coalesce(b.name,i.branch_id) bn,coalesce(nullif(b.currency,''),CASE WHEN b.country ILIKE '%austral%' THEN 'AUD' ELSE 'SGD' END) cur,
 coalesce(nullif(upper(trim(concat_ws(' ',s.first_name,s.last_name))),''),upper(i.customer_name),'Unknown customer') sn
 FROM invoices i LEFT JOIN branches b ON b.id=i.branch_id LEFT JOIN students s ON s.id=i.student_id
 WHERE lower(i.status) IN ('paid','verified') AND round(coalesce(i.balance_due,0)*100)=0 AND i.total_amount>0
 AND (p_branch IS NULL OR i.branch_id=p_branch)
 AND (coalesce(p_search,'')='' OR concat_ws(' ',i.invoice_number,i.customer_name,s.first_name,s.last_name) ILIKE '%'||p_search||'%')
), pay AS MATERIALIZED (
 SELECT p.*,greatest(0,public._payment_counted_amount(p)) counted,
 coalesce(p.verification_status,'pending') vs FROM payments p JOIN inv i ON i.id=p.invoice_id
 WHERE coalesce(p.verification_status,'pending')<>'rejected' AND p.amount>0
), pt AS (
 SELECT invoice_id,sum(counted) paid,sum(counted) FILTER (WHERE payment_method='credit') credits,
 sum(counted) FILTER(WHERE vs<>'verified') pending FROM pay GROUP BY invoice_id
), discounts AS (
 SELECT ii.metadata->>'discount_for_item' parent,sum(ii.total_amount) discount
 FROM invoice_items ii JOIN inv i ON i.id=ii.invoice_id
 WHERE ii.metadata->>'discount_for_item' IS NOT NULL AND coalesce(ii.metadata->>'refunded','false')<>'true'
 GROUP BY ii.metadata->>'discount_for_item'
), raw AS MATERIALIZED (
 SELECT ii.*,i.invoice_number,i.student_id,i.sn,i.branch_id,i.bn,i.cur,i.total_amount invoice_total,i.discount_amount invoice_discount,i.refunded_amount invoice_refund,i.issue_date,
 coalesce(pc.name,'Other') pc,coalesce(p.name,nullif(ii.description,''),'Unspecified item') pn,p.term_id product_term,p.is_adhoc_lesson,
 public._line_refund_gross(ii.unit_price,ii.quantity,ii.tax_rate,ii.tax_amount,ii.total_amount,
 CASE WHEN ii.metadata->>'customer_line_total' ~ '^[-]?[0-9]+([.][0-9]+)?$' THEN (ii.metadata->>'customer_line_total')::numeric END,coalesce(d.discount,0)) gross,
 coalesce(ii.metadata->>'refunded','false')='true' refunded,
 pt.paid,coalesce(pt.credits,0) credits,coalesce(pt.pending,0) pending_paid
 FROM invoice_items ii JOIN inv i ON i.id=ii.invoice_id LEFT JOIN products p ON p.id=ii.product_id LEFT JOIN product_categories pc ON pc.id=p.category_id
 LEFT JOIN discounts d ON d.parent=ii.id::text LEFT JOIN pt ON pt.invoice_id=i.id
 WHERE coalesce(pc.name,'')<>'Discount' AND ii.metadata->>'discount_for_item' IS NULL AND ii.total_amount>=0
), weights AS (
 SELECT r.*,sum(gross) OVER(PARTITION BY invoice_id) weight,
 coalesce(sum(gross) OVER(PARTITION BY invoice_id ORDER BY id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0) before_weight,
 sum(gross) OVER(PARTITION BY invoice_id ORDER BY id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) after_weight
 FROM raw r
), linked AS MATERIALIZED (
 SELECT r.*,public._report_cents(round(invoice_total*100)::bigint,before_weight,after_weight,weight) cents,
 t.id tid,t.start_date term_start,t.total_weeks term_weeks,
 gs.grading_date gd,gs.id gs_id,
 ce.id ce_id,ce.name ce_name,se.id se_id,se.name se_name,
 CASE WHEN r.metadata->'coverage_weeks' IS NOT NULL AND jsonb_typeof(r.metadata->'coverage_weeks')='array' AND jsonb_array_length(r.metadata->'coverage_weeks')=2 AND r.metadata->'coverage_weeks'->>0 ~ '^[0-9]+$' THEN (r.metadata->'coverage_weeks'->>0)::integer
 ELSE cw.wk END first_week,
 CASE WHEN r.metadata->'coverage_weeks' IS NOT NULL AND jsonb_typeof(r.metadata->'coverage_weeks')='array' AND jsonb_array_length(r.metadata->'coverage_weeks')=2 AND r.metadata->'coverage_weeks'->>1 ~ '^[0-9]+$' THEN (r.metadata->'coverage_weeks'->>1)::integer END last_week
 FROM weights r
 LEFT JOIN term_calendars t ON t.id::text=coalesce(nullif(r.metadata->>'term_id',''),r.product_term::text)
 LEFT JOIN LATERAL (SELECT g.grading_slot_id FROM grading_registrations g WHERE g.invoice_item_id=r.id ORDER BY g.created_at DESC LIMIT 1) gr ON true
 LEFT JOIN grading_slots gs ON gs.id::text=coalesce(gr.grading_slot_id::text,nullif(r.metadata->>'grading_slot_id',''))
 LEFT JOIN LATERAL (SELECT w.wk FROM public._term_teaching_weeks(t.id) w WHERE w.wstart>=nullif(r.metadata->>'coverage_start','')::date ORDER BY w.wk LIMIT 1) cw ON true
 LEFT JOIN LATERAL (SELECT c.event_id FROM competition_payment_submissions c WHERE c.matched_invoice_id=r.invoice_id AND c.event_id IS NOT NULL GROUP BY c.event_id HAVING (SELECT count(DISTINCT x.event_id) FROM competition_payment_submissions x WHERE x.matched_invoice_id=r.invoice_id)=1 LIMIT 1) cs ON true
 LEFT JOIN competition_events ce ON ce.id::text=coalesce(nullif(r.metadata->>'event_id',''),cs.event_id::text)
 LEFT JOIN LATERAL (SELECT s.event_id FROM seminar_payment_submissions s WHERE s.matched_invoice_id=r.invoice_id AND s.event_id IS NOT NULL GROUP BY s.event_id HAVING (SELECT count(DISTINCT x.event_id) FROM seminar_payment_submissions x WHERE x.matched_invoice_id=r.invoice_id)=1 LIMIT 1) ss ON true
 LEFT JOIN seminar_events se ON se.id::text=coalesce(nullif(r.metadata->>'event_id',''),ss.event_id::text)
), classified AS MATERIALIZED (
 SELECT l.*,
 CASE WHEN pc='Classes' AND NOT coalesce(is_adhoc_lesson,false) THEN 'Classes' WHEN pc='Grading' THEN 'Grading' WHEN pc='Competition' THEN 'Competitions' WHEN pc='Holiday Programmes, Seminars & Courses' THEN 'Seminars' ELSE 'Products' END cat,
 concat_ws(' · ',pn,nullif(size_variant,''),nullif(metadata->>'color_variant',''),nullif(metadata->>'design','')) label,
 CASE WHEN paid IS NULL OR paid<invoice_total-0.01 THEN 'Recorded payments do not cover the invoice'
 WHEN weight<=0 THEN 'No allocatable item amount'
 WHEN abs(weight-invoice_total)>greatest(0.05,coalesce(invoice_discount,0)*1.15+0.02) THEN 'Saved item amounts need reconciliation'
 WHEN pc='Classes' AND NOT coalesce(is_adhoc_lesson,false) AND (tid IS NULL OR first_week IS NULL OR coalesce(last_week,first_week+quantity-1)<first_week OR coalesce(last_week,first_week+quantity-1)>term_weeks) THEN 'Class coverage needs review'
 WHEN pc='Grading' AND gd IS NULL THEN 'Grading date is not linked'
 ELSE NULL END problem
 FROM linked l
), dates AS (
 SELECT c.*,w.wk::text slice,public._report_month(term_start,w.wk) rd,NULL::date hd,
 public._report_cents(cents,w.wk-first_week,w.wk-first_week+1,coalesce(last_week,first_week+quantity-1)-first_week+1) slice_cents,1::numeric qty,
 'class:'||coalesce(product_id::text,pn) gk,pn gl
 FROM classified c CROSS JOIN LATERAL generate_series(first_week,coalesce(last_week,first_week+quantity-1)) w(wk)
 WHERE cat='Classes' AND problem IS NULL
 UNION ALL
 SELECT c.*,'grading', (date_trunc('month',gd)+interval '1 month')::date,gd,cents,quantity::numeric,
 'grading:'||gs_id::text, 'Grading — '||to_char(gd,'DD/MM/YYYY') FROM classified c WHERE cat='Grading' AND problem IS NULL
 UNION ALL
 SELECT c.*,p.id::text,p.payment_date,NULL::date,
 public._report_cents(cents,coalesce(sum(p.counted) OVER(PARTITION BY c.id ORDER BY p.payment_date,p.id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),0),sum(p.counted) OVER(PARTITION BY c.id ORDER BY p.payment_date,p.id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW),c.paid),
 c.quantity*p.counted/nullif(c.paid,0),
 CASE WHEN cat='Competitions' THEN 'competition:'||coalesce(ce_id::text,pn) WHEN cat='Seminars' THEN 'seminar:'||coalesce(se_id::text,pn) ELSE 'product:'||coalesce(product_id::text,pn) END,
 CASE WHEN cat='Competitions' THEN coalesce(ce_name,pn) WHEN cat='Seminars' THEN coalesce(se_name,pn) ELSE pn END
 FROM classified c JOIN pay p ON p.invoice_id=c.invoice_id WHERE cat NOT IN ('Classes','Grading') AND problem IS NULL
 UNION ALL
 SELECT c.*,'review',NULL::date,gd,cents,quantity::numeric,'review:'||cat,'Needs review' FROM classified c WHERE problem IS NOT NULL
), filtered AS (
 SELECT d.* FROM dates d WHERE problem IS NOT NULL OR
 (cat IN ('Classes','Grading') AND rd BETWEEN date_trunc('month',p_from)::date AND date_trunc('month',p_to)::date)
 OR (cat NOT IN ('Classes','Grading') AND rd BETWEEN p_from AND p_to)
)
SELECT cat,gk,gl,coalesce(product_id::text,pn)||':'||label,label,id,invoice_id,invoice_number,student_id,sn,branch_id,bn,cur,rd,hd,
 CASE WHEN refunded OR problem IS NOT NULL THEN 0 ELSE qty END,
 CASE WHEN refunded OR problem IS NOT NULL THEN 0 ELSE slice_cents/100.0 END,
 CASE WHEN refunded OR problem IS NOT NULL THEN 0 ELSE round(slice_cents/100.0*credits/nullif(paid,0),2) END,
 CASE WHEN refunded OR problem IS NOT NULL THEN 0 ELSE round(slice_cents/100.0*pending_paid/nullif(paid,0),2) END,
 CASE WHEN refunded AND problem IS NULL THEN slice_cents/100.0 ELSE 0 END,problem
FROM filtered;
$$;
CREATE OR REPLACE FUNCTION public.access_sales_report(p_password text,p_from date,p_to date,p_branch text DEFAULT NULL,p_search text DEFAULT '',p_group text DEFAULT NULL,p_item text DEFAULT NULL,p_page integer DEFAULT 0,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE v jsonb;
BEGIN
 IF public._access_scope_read(p_password)<>'*' THEN RAISE EXCEPTION 'Only the all-branch password can view Report'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_from>p_to THEN RAISE EXCEPTION 'Choose a valid start and end date'; END IF;
 IF p_to-p_from>3660 THEN RAISE EXCEPTION 'Choose a date range of ten years or less'; END IF;
 IF p_branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=p_branch) THEN RAISE EXCEPTION 'Unknown branch'; END IF;
 WITH rows AS MATERIALIZED (SELECT * FROM public._access_report_rows(p_from,p_to,p_branch,left(coalesce(p_search,''),100))),
 items AS (SELECT category,group_key,group_label,item_key,item_label,currency,sum(amount) amount,sum(credit) credit,sum(pending) pending,sum(refund) refund,sum(quantity) quantity,count(DISTINCT invoice_id) invoices,count(DISTINCT item_id) FILTER(WHERE review IS NOT NULL) reviews FROM rows GROUP BY category,group_key,group_label,item_key,item_label,currency),
 catalogue AS (SELECT CASE WHEN c.name='Classes' AND NOT coalesce(p.is_adhoc_lesson,false) THEN 'Classes' WHEN c.name='Grading' THEN 'Grading' WHEN c.name='Competition' THEN 'Competitions' WHEN c.name='Holiday Programmes, Seminars & Courses' THEN 'Seminars' ELSE 'Products' END category,p.id::text key,p.name label FROM products p LEFT JOIN product_categories c ON c.id=p.category_id WHERE coalesce(c.name,'')<>'Discount'),
 details AS (SELECT * FROM rows WHERE (p_group IS NULL OR group_key=p_group) AND (p_item IS NULL OR item_key=p_item)),
 page AS (SELECT * FROM details ORDER BY report_date DESC NULLS FIRST,invoice_number,item_id,item_key OFFSET greatest(coalesce(p_page,0),0)*least(greatest(coalesce(p_limit,50),1),100) LIMIT least(greatest(coalesce(p_limit,50),1),100)),
 totals AS (SELECT currency,sum(amount) amount,sum(credit) credit,sum(pending) pending,sum(refund) refund,count(DISTINCT invoice_id) invoices,count(DISTINCT item_id) FILTER(WHERE review IS NOT NULL) reviews FROM rows GROUP BY currency)
 SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY category,group_label,item_label,currency) FROM items i),'[]'::jsonb),'catalogue',CASE WHEN p_group IS NULL AND p_item IS NULL THEN coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY category,label) FROM catalogue c),'[]'::jsonb) ELSE '[]'::jsonb END,'totals',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY currency) FROM totals t),'[]'::jsonb),'rows',CASE WHEN p_group IS NOT NULL OR p_item IS NOT NULL THEN coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM page p),'[]'::jsonb) ELSE '[]'::jsonb END,'count',(SELECT count(*) FROM details)) INTO v;
 RETURN v;
END;
$$;
REVOKE ALL ON FUNCTION public._report_month(date,integer),public._report_cents(bigint,numeric,numeric,numeric),public._access_report_rows(date,date,text,text),public.access_sales_report(text,date,date,text,text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.access_sales_report(text,date,date,text,text,text,text,integer,integer) TO anon,authenticated;
COMMENT ON FUNCTION public.access_sales_report(text,date,date,text,text,text,text,integer,integer) IS 'All-branch-password-only paid-sales report. Read-only, monthly class/grading allocation, exact payment dates for other items. Does not change financial history.';