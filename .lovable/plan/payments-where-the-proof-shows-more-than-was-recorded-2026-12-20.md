# Payments where the proof shows more than was recorded

## What happened to Yik En Hao (INV-202612-0144) — verified

- Invoice total: S$583.15, created by staff on 05/12/2026.
- The student held S$10.90 credit (S$10.00 "2026 Term 4 Early Payment Discount" + S$0.90 "GST Adjustment", both added manually on 12–13/12/2026).
- On 20/12/2026 the parent opened /hello at 13:24, transferred S$583.15 at 13:28 and submitted the proof at 13:31.
- /hello applied the S$10.90 credit automatically, so it recorded PayNow S$572.25 + credit S$10.90 = S$583.15.
- The scan read the proof correctly: S$583.15. It is the recorded amount (S$572.25) that differs, not the scan.
- Result: the family paid the full S$583.15 in cash and also lost S$10.90 credit. They are S$10.90 out of pocket, and nothing was flagged.

## Why it was not flagged — verified

- A proof showing less than recorded is treated as a shortage. A proof showing more is ignored: the payment counts at its recorded amount.
- Because recorded payments (S$572.25 + S$10.90) equal the invoice total, the payment was auto-verified as "all payments add up", with no overpayment request raised.
- The scan status stayed "mismatch", so the row does appear in the exceptions list, but with no explanation and no action attached.

## Not confirmed

- Why the parent transferred S$583.15 instead of S$572.25. /hello records no log of the amount it displayed. The PayNow code is a fixed code, so the parent types the amount. Two likely causes: the invoice card shows S$583.15 directly above the amount to pay, or the credit figure had not loaded yet when the parent read the screen (it starts at zero until loaded).

## How widespread — verified

Since 01/10/2026, 26 non-rejected payments have a proof larger than the amount recorded against that proof.

- Most are one transfer for two siblings, uploaded once per invoice (for example INV-202612-0077 / 0078: S$1,242.60 = 2 × S$621.30). These are fully accounted for and only look like mismatches.
- Two already have overpayment requests (INV-202612-0335, INV-202612-0566).
- Unflagged and needing review:
  - INV-202612-0144 — S$10.90 (credit also used)
  - INV-202612-0572 — S$21.80 (credit also used; staff-recorded)
  - INV-202612-0150 — S$10.90
  - INV-202611-0396 — S$32.70
  - INV-202611-0217 — S$25.00
  - INV-202610-0091 — S$10.76
  - INV-202611-0171 / 0170 — S$8.45 / S$2.45
  - INV-202611-0192 / 0491 — S$0.90 each
  - INV-202610-0099 — S$0.06

## Agreed rules

- Credit is always used first. It is never released because the parent transferred more.
- Every overpayment is always shown.
- Branch staff, the all-branch password (Hp97533488) or superadmin are asked to credit the overpayment.

## Proposed changes

1. Always raise an overpayment when the proof shows more than was recorded
   - Credit stays applied first, exactly as today.
   - The extra amount on the proof becomes an overpayment request, one per payment, never duplicated.
   - Yik's case: PayNow S$572.25 + credit S$10.90 stay as recorded; an overpayment of S$10.90 is raised for crediting back.
   - A transfer shared across several invoices (same proof or same bank reference) is compared against the combined amount, so sibling payments are not flagged as overpaid.

2. Always show overpayments
   - Auto-verified payments with an overpayment are never hidden from the verification list.
   - The invoice's payment row shows "Proof S$583.15 · recorded S$572.25 · overpaid S$10.90" with the request's status.
   - Overpayment requests appear in Approval Requests on the superadmin dashboard, the /access Summary and the approvals phone app.

3. Who can credit an overpayment
   - Branch staff for their own branch's invoices, the all-branch password for any branch, and superadmin.
   - Choices stay the same: credit the student, credit a sibling, or pay another invoice.
   - Who decided and when is recorded on the request and on the credit.

4. /hello payment screen
   - Do not show the amount to pay until the student's credit has loaded.
   - When the uploaded proof shows more than the amount to pay, tell the parent the extra will be kept as credit after staff review.

5. Existing records
   - Raise overpayment requests for the unflagged invoices listed above, starting with INV-202612-0144 (S$10.90) and INV-202612-0572 (S$21.80). No credit is granted automatically; payments and invoices stay unchanged.
   - Mark sibling transfers as shared so they stop appearing as mismatches.

6. Checks
   - Rollback-only tests: extra transfer with credit used, extra transfer without credit, shared sibling transfer, exact payment, shortage (unchanged), retried submission, branch password limited to its own branch.
   - /hello on desktop and phone: credit loading state and the extra-amount notice.
   - Confirm each overpayment shows once in the verification list, Approval Requests and the phone app.

## Technical details

- `_payment_counted_amount` only substitutes the scan when `proof_scan_amount < amount`; `_auto_verify_invoice_payments` computes `v_over` from counted amounts, so a larger scan never reaches `_queue_overpayment`. Both stay as they are for shortages.
- Migration: after a scan is saved (payments sync trigger and `_auto_verify_invoice_payments`), compute excess = scan − sum of non-rejected amounts sharing the proof URL or scan reference; when positive, call `_queue_overpayment` with ref `scan-over:<payment id>` regardless of whether credit was used.
- `_overpayment_resolve` currently allows superadmin/all-branch only: extend its guard through `_approval_actor_ok` / `_access_branch_check` so a branch password resolves requests for its own branch's invoices; credit-to-sibling and pay-another-invoice targets must also be in that branch scope unless all-branch.
- `_auto_payment_tallies` already excludes scan ≠ amount; additionally treat scan = shared total as tallying, and never hide a payment with a pending `overpayment_credit` request.
- `scan-payment-proof` writes `shared_total` into `proof_scan_details` for shared transfers.
- `PublicHelloChat.tsx`: gate both payment summaries on the credit query having loaded; `PaymentProofScanNotice` gets the extra-amount message when scan > expected.
- Phone app: overpayment card decision enabled per the same guard (`src/lib/approvals`).
- Backfill requests run as a reviewed migration; no payments or invoices are deleted or altered.
