DO $$ DECLARE inv uuid; src invoices%ROWTYPE; it invoice_items%ROWTYPE;
BEGIN
 SELECT * INTO src FROM invoices WHERE invoice_number='INV-202611-0110';
 SELECT * INTO it FROM invoice_items WHERE invoice_id=src.id ORDER BY created_at LIMIT 1;
 INSERT INTO invoices(invoice_number,student_id,branch_id,issue_date,due_date,status,subtotal,tax_amount,total_amount,amount_paid,balance_due,created_by)
 VALUES('TEST-DETAILS-EDIT-20261206',src.student_id,src.branch_id,current_date,current_date,'draft',27.52,2.48,30,0,30,'restricted-edit-test') RETURNING id INTO inv;
 INSERT INTO invoice_items(invoice_id,product_id,description,quantity,unit_price,tax_rate,tax_amount,total_amount,size_variant,metadata,created_by)
 VALUES(inv,it.product_id,it.description,1,27.52,it.tax_rate,2.48,30,'130',jsonb_build_object('limited_edition',true,'design','White','color_variant','White','size','130'),'restricted-edit-test');
END $$;