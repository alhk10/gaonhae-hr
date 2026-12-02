# Override lists: hide "Seen", clickable names and invoice numbers

Applies to the Grading fee overrides and Discount overrides lists (in /access Summary and the Superadmin dashboard).

## What changes
1. Rows already marked seen no longer show the grey "Seen" label. Unseen rows keep the "Mark seen" button.
2. The student name in each row is clickable and opens that student's details.
3. Discount override rows show the invoice number (e.g. INV-202611-0452) next to the product, and clicking it opens the invoice.
4. Grading fee override rows show the linked grading invoice number when one exists, also clickable.

## Finding: invoice links are not saved today
All 146 discount override records have no invoice attached, because the override is logged while the invoice is still being filled in, before it is saved. So:
- Going forward, the invoice is attached to the log entry as soon as the invoice is saved.
- Existing records are matched to their invoice by student, product name and time (invoice created within a few minutes after the log for the same student). Rows with no confident match simply show no invoice number.
- "Student not chosen" rows stay as plain text (no student to open).

## Technical details
- `DiscountOverridesList.tsx` / `GradingOverridesList.tsx`: drop the `Seen` span; wrap name and invoice number in link-styled buttons; open the existing student details dialog and `InvoiceDetailDialog`.
- `log_discount_override` callers in `InvoiceDialog.tsx`: collect returned log ids during editing, then after insert update `invoice_id` via a password-gated RPC `access_discount_override_attach_invoice(p_password, p_ids, p_invoice_id)` (superadmin path updates directly).
- `access_discount_overrides` RPC and the superadmin query return `invoice_id` + `invoice_number`; grading list resolves the invoice via `grading_registrations` linked invoice.
- One-off backfill migration matching existing log rows to invoices (same student, invoice item with matching product, created within 15 minutes after the log).
