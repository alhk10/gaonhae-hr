# Clearer Submission Correction Requests card

## What changes for staff
Each correction request card shows three clear things:

1. **What will change if you approve.** Each field gets its own line with the current value and the new value, for example:
   - Amount: S$49.05 → S$45.00
   - Payment method: PayNow → Bank transfer
   - Email: old@… → new@…
   - Phone: … → …
   Only fields the request will actually change are listed. A field whose new value is the same as the current one shows as "(no change)".
2. **"No changes – note only".** This label replaces the "—" when approving would change nothing. The Approve button becomes **Close (note only)**, and the confirmation says nothing will be changed.
3. **Invoice / payment status.** When the request is linked to an invoice: the invoice number, its status (Paid / Partially paid / Unpaid), Total, Paid and Balance due, and how many payments are recorded, for example "INV-202611-0215 · Paid · S$49.05 paid · S$0.00 due · 2 payments". When the request is linked to a submission with no invoice yet, a "No invoice yet" badge.

The staff note and who requested it are still shown underneath.

## Technical details
- Today the card shows only amount, email and phone, but approval also applies `payment_method`. That will be shown too, so the card lists everything that approval changes.
- New read-only SECURITY DEFINER RPC `get_submission_edit_request_context(p_ids uuid[])`. For each request it returns the current values of the target record (amount, email, phone, payment_method) using the same per-source lookup as `approve_submission_edit_request` (grading, competition, seminar, guards, school_fees, and school_fees_hello = the latest non-credit payment on the invoice), plus the linked invoice's number, status, total, amount_paid, balance and payment count. It has the same grants as the existing pending-request read.
- `publicDuplicateSubmissionService.ts`: type `proposed_changes` gains `payment_method`, and a new fetch for the context.
- `SubmissionDeleteApprovals.tsx`: per-field diff lines, the note-only label and button text, and the invoice status line with coloured badges (green paid, amber partial, red unpaid).
- Approve/Reject behaviour and the approval function do not change.
- Check: Louisa's request (PAY-202611-0155) should show "No changes – note only" and "Paid · S$0.00 due".
