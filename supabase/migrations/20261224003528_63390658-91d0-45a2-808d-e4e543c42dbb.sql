DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('payroll_internal.allowance_items(text,text)'::regprocedure) INTO d;
 IF strpos(d,'SELECT item FROM jsonb_array_elements(state) WHERE')=0 THEN RAISE EXCEPTION 'Allowance edit alias patch missing'; END IF;
 d:=replace(d,'SELECT item FROM jsonb_array_elements(state) WHERE','SELECT value AS item FROM jsonb_array_elements(state) WHERE');
 EXECUTE d;
END $$;
