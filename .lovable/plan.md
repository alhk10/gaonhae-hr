# Submission Correction Request details

## What staff will see
- Keep the existing source, student, payment reference, amount, proposed changes, reason, request time, and Approve/Reject actions.
- Make the student name open the existing student-details window. Use the matched student first, then the linked invoice's student; leave plain text when neither exists.
- Make the invoice number open the existing invoice window. Keep “No invoice yet” when there is no linked invoice.
- Keep the invoice status, total, paid, balance and payment count, and add the branch plus live transaction details:
  - Grading: belt/product, slot, and remark.
  - Competition: event, categories, competition/reporting times, and court.
  - Seminar: event, package, belt, and sessions.
  - Uniforms & guards: products, variants, and quantities.
  - School-fee submissions and `/hello` invoices: submitted/invoice item descriptions and quantities.
- Show clear loading, unavailable, and missing-record states without blocking the existing approval decision.

For the current example, the card can identify LOUISA GOH XIN RUI, Bukit Merah, INV-202611-0215, its Foundation 1 >> Foundation 2 item, and the existing paid/verified invoice summary.

## Technical changes
- Extend `get_submission_edit_request_context` to return `student_id`, `invoice_id`, `branch_name`, and a source-specific `details` JSON value alongside its current values.
- Resolve the matched invoice for grading, competition and seminar submissions as well as guards and `/hello`; resolve `/hello` details from its invoice and line items.
- Keep the lookup superadmin-only, readable only by authenticated users, and use the signed-in superadmin's own permissions. Do not change `approve_submission_edit_request` or rejection behavior.
- Extend the service context type and update `SubmissionEditApprovals` to use `StudentLink`, `InvoiceLink`, and the existing transaction-detail formatter.
- Reuse the existing shared approval-link provider; no new student or invoice dialog is needed.
- No table, request-payload, or approval-rule changes.

## Verification
- Check the real LOUISA request resolves to the correct student, invoice, branch, item, totals, and payments without approving or rejecting it.
- Exercise every correction source, missing student/invoice fallbacks, and both clickable destinations with controlled reads.
- Check desktop and mobile layouts and confirm Approve/Reject still call the unchanged request IDs and functions.
- Run the relevant formatter tests and compilation; confirm the revised lookup introduces no new security warning.
