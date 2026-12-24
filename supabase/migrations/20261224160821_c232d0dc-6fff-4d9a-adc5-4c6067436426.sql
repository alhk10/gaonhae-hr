CREATE FUNCTION public.payroll_save_casual_work_batch(p_employee text,p_changes jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c jsonb; actual jsonb; d date; result jsonb; results jsonb:='[]';
BEGIN
 PERFORM public._payroll_guard();
 PERFORM 1 FROM employees WHERE id=p_employee AND type='Casual' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Casual employee not found'; END IF;
 IF p_changes IS NULL OR jsonb_typeof(p_changes)<>'array' THEN RAISE EXCEPTION 'Choose attendance changes'; END IF;
 IF jsonb_array_length(p_changes) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Save between 1 and 100 attendance changes'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_changes) x WHERE x->>'action' IS NULL OR x->>'action' NOT IN('save','remove') OR x->>'date' IS NULL OR x->>'date' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' OR jsonb_typeof(x->'expected') IS DISTINCT FROM 'object') THEN RAISE EXCEPTION 'Invalid attendance change'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_changes) x GROUP BY x->>'date',x->>'action' HAVING count(*)>1) THEN RAISE EXCEPTION 'Choose each work date once per action'; END IF;
 FOR c IN SELECT value FROM jsonb_array_elements(p_changes) ORDER BY value->>'date',value->>'action' LOOP
  d:=(c->>'date')::date;
  PERFORM payroll_internal.casual_period_guard(p_employee,to_char(d,'YYYY-MM'));
  PERFORM 1 FROM slot_bookings_new WHERE employee_id=p_employee AND date=d FOR UPDATE;
  PERFORM 1 FROM attendance WHERE employee_id=p_employee AND date=d FOR UPDATE;
  SELECT jsonb_build_object('bookings',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id::text,'branch',b.branch_id::text,'status',b.status) ORDER BY b.id::text) FROM slot_bookings_new b WHERE b.employee_id=p_employee AND b.date=d AND b.status='approved'),'[]'::jsonb),'attendance',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id::text,'checkIn',a.check_in::text,'checkOut',a.check_out::text,'location',a.location,'status',a.status) ORDER BY a.id::text) FROM attendance a WHERE a.employee_id=p_employee AND a.date=d),'[]'::jsonb)) INTO actual;
  IF actual IS DISTINCT FROM c->'expected' THEN RAISE EXCEPTION 'Attendance on % changed since opened. Reload before saving.',to_char(d,'DD/MM/YYYY'); END IF;
  IF c->>'action'='remove' AND NOT EXISTS(SELECT 1 FROM slot_bookings_new WHERE id=c->>'bookingId' AND employee_id=p_employee AND date=d AND status='approved') THEN RAISE EXCEPTION 'Booking not found on %',to_char(d,'DD/MM/YYYY'); END IF;
 END LOOP;
 FOR c IN SELECT value FROM jsonb_array_elements(p_changes) ORDER BY CASE WHEN value->>'action'='remove' THEN 0 ELSE 1 END,value->>'date' LOOP
  d:=(c->>'date')::date;
  BEGIN
   IF c->>'action'='remove' THEN
    PERFORM payroll_internal.payroll_remove_casual_work(p_employee,c->>'bookingId');
    result:=jsonb_build_object('action','remove','date',d,'booking_id',c->>'bookingId');
   ELSE
    IF c->>'checkIn' IS NULL OR c->>'checkOut' IS NULL OR c->>'checkIn' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR c->>'checkOut' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN RAISE EXCEPTION 'Enter clock-in and clock-out'; END IF;
    result:=payroll_internal.payroll_save_casual_work(p_employee,d,c->>'branchId',(c->>'checkIn')::time,(c->>'checkOut')::time,c->>'bookingId');
    result:=result||jsonb_build_object('action','save','date',d);
   END IF;
  EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Attendance on %: %',to_char(d,'DD/MM/YYYY'),SQLERRM;
  END;
  results:=results||jsonb_build_array(result);
 END LOOP;
 RETURN jsonb_build_object('changes',results);
END $$;
REVOKE ALL ON FUNCTION public.payroll_save_casual_work_batch(text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.payroll_save_casual_work_batch(text,jsonb) TO authenticated,service_role;