# Transaction Delete Request Details

## Details and clickable links

- Expand every card under **Transaction Delete Requests**, covering school fees, grading submissions, grading registrations, competitions, seminars, and uniforms & guards.
- Keep the existing transaction type, reference, submitted amount, reason, requester, request time, and Approve/Reject actions.
- Make the student name open the existing student details window. Use the matched student where available, otherwise the linked invoice's student; leave the name as plain text when neither exists.
- Show the linked invoice number as a button that opens the existing invoice details window. Show “No linked invoice” when the transaction has no invoice.
- Add the linked invoice's payment status, total, paid amount and outstanding balance so the reviewer can see the financial effect before deleting.
- Add branch and useful source-specific details from the live transaction:
  - Grading registration: belt transition, grading date/time and remark.
  - Grading submission: available grading and belt details.
  - Competition: event and entered categories.
  - Seminar: event, package and session dates.
  - Uniforms & guards: ordered product names, variants and quantities.
  - School fees: submitted item descriptions.
- Preserve clear fallbacks for unmatched students, missing invoices and unavailable optional details. Do not change what approval deletes or how rejection works.

## Technical details

- Add a batched, superadmin-only `get_submission_deletion_request_context(p_ids uuid[])` database function for the pending cards.
- Resolve each invoice from the saved request link when present, otherwise from the source's matched invoice, the guards purchase invoice, or the grading registration's invoice item. Resolve the student from the source or linked invoice without saving duplicate copies on the request.
- Return the student/invoice IDs, invoice number/status/total/paid/balance, branch name and a small source-specific details payload. Missing records return null details rather than failing the whole list.
- Restrict the new function with the existing superadmin check; revoke public/anon execution and grant only authenticated execution.
- Add the context type and loader to `submissionDeletionRequestService`, queried by the sorted request IDs.
- Update `SubmissionDeleteApprovals.tsx` to use the existing `StudentLink`, `InvoiceLink` and invoice status badge. The dashboard already provides their shared detail windows, so no second dialog implementation is needed.
- Reuse the existing guards order formatter for product/variant lines. Leave all existing approval and deletion functions unchanged.

## Verification

- In a rolled-back database check, verify the pending CHONG YU HAN grading-registration request resolves to the student, Jurong West, Red Tip → Red, 20/12/2026 at 12:10 and paid invoice INV-202610-0175.
- Exercise every source type and missing-student/missing-invoice fallbacks without approving or deleting a real request.
- On desktop and mobile, check the added details and click the student and invoice links to confirm they open the correct records.
- Run the project checks and confirm Approve/Reject behaviour and request counts remain unchanged.
