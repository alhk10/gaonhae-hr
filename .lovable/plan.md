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

## Proposed changes

1. Credit is used only when needed
   - When a /hello proof shows the family transferred more than the cash amount recorded, and credit was put on hold for the same invoice in the same checkout, release that credit back to the student (up to the extra transferred) and record the cash payment at what was actually received.
   - Yik's case would become: PayNow S$583.15, credit S$10.90 returned, invoice paid in full, nothing overpaid.

2. Any remaining extra becomes an overpayment request
   - If the proof still exceeds what the invoice needs after step 1, raise the existing overpayment request for superadmin (credit self, credit sibling, or pay another invoice). One request per payment, never duplicated.
   - A transfer shared across several invoices (same proof or same bank reference) is compared against the combined amount, so sibling payments are not flagged.

3. /hello payment screen
   - Do not show the amount to pay until the student's credit has loaded.
   - When the uploaded proof shows more than the amount to pay, tell the parent plainly: the extra amount will be kept as credit after review.

4. Correct existing records
   - INV-202612-0144 (Yik En Hao): apply step 1 — PayNow S$583.15, S$10.90 credit returned, with a note on the payment. Invoice stays Paid & Verified at S$0.00.
   - INV-202612-0572: same correction (S$21.80 credit returned), after confirming the proof.
   - The other unflagged invoices above: raise overpayment requests for superadmin to decide; no credit is granted automatically.
   - Sibling transfers: mark as shared so they stop appearing as mismatches.

5. Checks
   - Rollback-only tests: extra transfer with credit on hold, extra transfer without credit, shared sibling transfer, exact payment, shortage (unchanged), retry of the same submission.
   - /hello on desktop and phone: credit loading state and the extra-amount notice.
   - Confirm the exceptions list and overpayment list show each case once.

## Technical details

- `_payment_counted_amount` only substitutes the scan when `proof_scan_amount < amount`; `_auto_verify_invoice_payments` computes `v_over` from counted amounts, so a larger scan never reaches `_queue_overpayment`.
- Change `_auto_verify_invoice_payments` (migration): before verifying, compute per-payment excess = scan − sum of amounts sharing the proof URL or scan reference; release matching pending `credit` payments and their `credit_hold` rows from the same `client_ref` checkout, raise the cash payment amount, then queue leftover via `_queue_overpayment` with ref `scan-over:<payment id>`.
- Keep `_payment_counted_amount` and shortage handling unchanged.
- `scan-payment-proof` writes `shared_total` into `proof_scan_details` for shared transfers; `_auto_payment_tallies` treats scan = shared total as tallying.
- `PublicHelloChat.tsx`: gate both payment summaries on the credit query having loaded; `PaymentProofScanNotice` gets an "extra kept as credit" message when scan > expected.
- Data corrections run as a reviewed migration with payment notes; no payments or invoices are deleted.
