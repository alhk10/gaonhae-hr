DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('payroll_internal.payroll_holiday_recount_apply(text)'::regprocedure) INTO d;
 IF strpos(d,'jsonb_array_elements(preview->''leave'') x WHERE (x->>''locked'')')=0 THEN RAISE EXCEPTION 'Holiday guard patch missing'; END IF;
 d:=replace(d,'jsonb_array_elements(preview->''leave'') x WHERE (x->>''locked'')','jsonb_array_elements(preview->''leave'') entry WHERE (entry.value->>''locked'')');
 EXECUTE d;
END $$;
