DO $$ DECLARE inv uuid; BEGIN
 SELECT id INTO inv FROM invoices WHERE invoice_number='TEST-DETAILS-EDIT-20261206' AND created_by='restricted-edit-test';
 IF inv IS NOT NULL THEN
  PERFORM public._delete_invoice_with_refund(inv,'restricted-edit-test cleanup',NULL,false);
  DELETE FROM guards_purchases WHERE invoice_id=inv OR (notes='Staff invoice' AND matched_student_id=(SELECT student_id FROM invoices WHERE id=inv));
 END IF;
END $$;