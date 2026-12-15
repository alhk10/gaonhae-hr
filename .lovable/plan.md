# Duplicate payment badge opens the other invoice

## What changes for staff

In Payment Verification, the red "Possible duplicate – same transfer as PAY-…" badge becomes clickable.

- The badge names the invoice the same transfer was already used on, for example "Possible duplicate – same transfer as PAY-202612-0055 on INV-202612-0212".
- Clicking it opens that invoice in the same view window used when clicking an invoice number on the card, so staff can compare both before choosing Verify, Reject or Delete.
- The card's own invoice number, Edit Invoice and the other buttons stay as they are.

## When the earlier payment no longer exists

Three payments carry this badge today. Only one still has its earlier payment on record:

| Waiting payment | Invoice | Flagged against | Earlier payment |
|---|---|---|---|
| PAY-202612-0163 | INV-202612-0315 | PAY-202612-0055 | Exists, verified on INV-202612-0212 |
| PAY-ACC-…-3680da (S$98.10) | INV-202612-0426 | PAY-ACC-20261212014052-8afdf3 | No longer on record |
| PAY-ACC-…-41fae1 (S$49.05) | INV-202612-0426 | PAY-202612-0190 | No longer on record |

For the last two (including the one in the screenshot), there is nothing to open. The badge will instead read "Earlier payment PAY-… was removed – no other payment uses this transfer", in amber rather than red, and will not be clickable. Their status is not changed automatically; staff still decide.

## Not changed

- How duplicates are detected, and the rule that same-transfer proofs stay pending.
- No payment, invoice or status is changed by this work.

## Technical details

- `src/components/dashboard/PaymentVerificationApprovals.tsx`: after the pending payments load, one extra query looks up `payments` by the `proof_scan_details.duplicate_of` payment numbers and returns `invoice_id` and invoice number (the page is superadmin-only and already reads these tables directly, so no database change is needed).
- The badge renders as a button calling the existing `ApprovalLinks` invoice opener (`InvoiceDetailDialog`); `ApprovalLinks.tsx` gains a small exported hook for that, falling back to a plain badge outside the provider.
- Badge text/colour logic goes into a small pure helper with a test (found, removed, no number recorded).
- Check on screen that the badge opens INV-202612-0212 and that the two removed cases show the amber wording.
