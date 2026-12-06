# Make invoice deletion refund payments as credit and cancel linked orders

## What happens today (checked)
When a deletion is approved (Superadmin dashboard or /access Summary), the invoice is removed and:
- **Payments are deleted, not refunded.** Money the family paid disappears with no student credit.
- **Grading:** registrations linked to the invoice lines are removed (OK). The grading payment form stays "verified" but loses its invoice link.
- **Competition:** a linked competition (or seminar) entry blocks the deletion with a database error, so these invoices can't be deleted at all.
- **Uniforms, guards, accessories, Limited Edition:** the order stays "paid & verified" with no invoice (the same broken state seen on Kai's order). Stock is not returned.
- **Class lessons:** entitlements and unmarked bookings are removed (OK).
- The approval record itself is wiped along with the invoice, so there's no trace in the approval lists.

## Changes
1. **Refund to credit:** before deleting, add one student credit equal to the verified/pending payments counted on the invoice (excluding rejected payments and earlier credit already applied back), described "Refund from deleted invoice INV-…". Never credits twice for the same invoice.
2. **Cancel linked items:**
   - Grading payment forms → status cancelled; grading registrations removed (as now).
   - Competition and seminar entries → status cancelled, link cleared, so deletion no longer fails.
   - Uniforms/guards/accessories/Limited Edition orders → status cancelled, link cleared, and stock that was deducted goes back.
   - Studio rental submissions → cancelled.
3. **Keep the record:** the approval request is kept as "approved" with invoice number, total and credit amount, instead of disappearing.
4. One shared database routine does all of this, used by both the Superadmin dashboard and /access Summary, so both give the same result.

## Technical details
- New `_delete_invoice_with_refund(p_invoice_id, p_reviewer)` SECURITY DEFINER (revoked from public): sums counted payments via `_payment_counted_amount`, inserts `student_credits` (type `refund`, idempotent on invoice reference), updates `grading_payment_submissions`, `competition_payment_submissions`, `seminar_payment_submissions`, `guards_purchases` (+ inventory movement reversal), `studio_rental_submissions`, then runs the existing cleanup and deletes.
- Change `invoice_deletion_requests.invoice_id` FK to ON DELETE SET NULL, and add `invoice_number`, `invoice_total`, `credit_amount` snapshot columns.
- `access_invoice_deletion_decide` and a new superadmin RPC call it; `approveInvoiceDeletionRequest` in `invoiceDeletionRequestService.ts` switches to the RPC.
- Add a test for "deleted invoice with S$X paid creates exactly S$X credit once".
- Pending: Joash Chong INV-202611-0161 (S$517.75, partially paid) would get its paid amount back as credit when approved.
