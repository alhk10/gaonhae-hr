# Requests must always show who and which invoice

## What happened

The blank "Delete invoice — change" request was sent from /access on 01/01/2027 at 13:35.

- Its invoice no longer exists. Deleting an invoice clears the link on its delete request, and the request itself had never saved the invoice number or student name. The card therefore had nothing to show.
- It most likely belongs to **JUNRUI ELIJAH KOH**, Balmoral. Branch staff deleted three Balmoral draft invoices directly after it was sent:

| Invoice | Total | Deleted | Student |
|---|---|---|---|
| INV-202701-0007 | S$635.00 | 13:43 | JUNRUI ELIJAH KOH (confirmed from an earlier report) |
| INV-202701-0009 | S$625.88 | 13:44 | Not recorded |
| INV-202701-0011 (first use of this number) | S$625.85 | 13:48 | Not recorded, created after the request |

- So the request was for 0007 or 0009. The request itself does not record which.
- His replacement invoice, INV-202701-0011, is S$655.85 and verified.
- The request is no longer needed. Approving or rejecting it changes no invoice, payment or credit.

## Other gaps found

| Where | Gap | Affected now |
|---|---|---|
| Delete invoice requests | Not closed when the invoice is deleted another way. Edit, refund and overpayment requests already are. | 1 request |
| Superadmin dashboard and phone app | The same request shows "Unknown Student" or no name | Same request |
| Delete and edit requests for non-student customers | Name can be blank because only student names are read | 0 waiting; 6 such invoices exist |
| Payment shortages | Student name is shown but cannot be clicked | Every shortage listed |
| Transaction delete requests on /access | If the linked invoice is deleted, the card offers a "View" link that opens nothing | 0 waiting |
| Invoice window | While a second invoice loads, the first invoice's details and buttons stay active. Staff can act on the new invoice using the old one's paid or draft status. | Can happen any time |

The invoice window gap may explain why a draft went to approval, as drafts are normally deleted directly. I cannot confirm that from the saved records.

All 19 other waiting requests have both a name and an invoice. Withdrawals, merges, grading deletions and discount requests save the student's name. New discount requests have no invoice number because the invoice is only created on approval.

## What will change

1. **Save the details with the request.** Every new delete request keeps the student or customer name, invoice number and total, so they stay visible whatever happens to the invoice.
2. **Close requests automatically.** When an invoice is deleted by any route, its waiting delete request closes as "Invoice already deleted" and leaves the list. The record is kept.
3. **Close the current blank request** the same way, with a note that the invoice was deleted directly at Balmoral. I will not write a guessed invoice number on it.
4. **Show names everywhere.** /access, the Superadmin dashboard and the phone app use the live invoice first, then the saved details. Non-student customers show their customer name.
5. **Make links work.** Payment shortage names become clickable on both pages. Links to deleted invoices become plain text.
6. **Make the invoice window safe.** Opening another invoice clears the previous details, reason and buttons until the new one has loaded.

Who can approve, refund choices and how invoices are deleted stay the same. No invoice, payment or credit is changed.

## Checks

- Delete a draft that has a waiting request: the request closes and keeps its name and number.
- Approve and reject normal requests, paid and unpaid: same results as today.
- Delete an invoice as superadmin and from a fees submission: the request also closes.
- A request for a non-student customer shows the customer name.
- Switch quickly between a paid and a draft invoice: no old details or buttons appear.
- Check the request cards at desktop and phone width. Database checks run on temporary records that are rolled back.

## Technical details

- Migration: add `student_id` and `student_name` to `invoice_deletion_requests`; `invoice_number` and `invoice_total` already exist. A BEFORE INSERT trigger fills all four, covering both `request_private.submit_invoice_deletion` and the signed-in insert in `invoiceDeletionRequestService.ts`. Name uses the student, else `invoices.customer_name`.
- Extend `_reject_pending_actions_on_invoice_delete` to set pending deletion requests to `superseded`, with `reviewed_by = 'system: invoice deleted'`, and fill any missing details from `OLD`. `_delete_invoice_with_refund` marks its own request approved first, so approvals are unaffected.
- Close request `4a26cce0-8d58-4fec-a141-56a6ac79d752` only if it is still pending and has no invoice.
- `access_pending_approvals`: fall back to saved details, and to `customer_name` for deletions, edits and item refunds.
- `access_deletion_approvals`: return the invoice id from the joined invoice, not the stored value.
- Payment shortages: add `student_id` to `_payment_shortage_rows` and both list functions, keeping current permissions and branch limits.
- UI: `PendingApprovalsList`, `InvoiceDeletionApprovals`, `PaymentShortageList`, `InvoiceDetailDialog`, and the deletion card in `src/lib/approvals/cards.ts`. The phone app's API shape is unchanged.
- Tests: new `supabase/tests/invoice_deletion_request_links.sql`; extend `cards.test.ts`; add a dialog test for switching invoices.
