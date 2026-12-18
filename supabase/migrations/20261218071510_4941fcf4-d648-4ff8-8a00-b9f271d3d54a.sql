CREATE OR REPLACE FUNCTION public._report_line_gross(p_unit numeric,p_qty numeric,p_rate numeric,p_tax numeric,p_total numeric,p_customer numeric,p_discount numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN p_rate>0 AND p_rate<1 THEN greatest(0,round(p_total+CASE WHEN abs((p_total-coalesce(p_tax,0))-round(coalesce(p_unit,0)*coalesce(p_qty,1),2))<0.05 THEN least(0,coalesce(p_discount,0)) ELSE 0 END,2))
 ELSE round(greatest(0,least(p_total+least(0,coalesce(p_discount,0)),coalesce(p_customer,p_total+least(0,coalesce(p_discount,0)))))+coalesce(p_tax,0),2) END;
$$;
REVOKE ALL ON FUNCTION public._report_line_gross(numeric,numeric,numeric,numeric,numeric,numeric,numeric) FROM PUBLIC,anon,authenticated;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public._access_report_rows(date,date,text,text)'::regprocedure) INTO d;
 IF position('public._line_refund_gross' IN d)=0 THEN RAISE EXCEPTION 'Expected report amount helper missing'; END IF;
 d:=replace(d,'public._line_refund_gross','public._report_line_gross');EXECUTE d;
 IF _report_line_gross(100,1,.08,0,100,NULL,-10)<>90 THEN RAISE EXCEPTION 'Saved zero tax not preserved'; END IF;
 IF _report_line_gross(100,1,9,8.1,100,NULL,-10)<>98.1 THEN RAISE EXCEPTION 'Exclusive saved tax not preserved'; END IF;
 IF _report_line_gross(100,1,.09,8.1,108.1,NULL,-10)<>98.1 THEN RAISE EXCEPTION 'Inclusive saved tax not preserved'; END IF;
END $$;