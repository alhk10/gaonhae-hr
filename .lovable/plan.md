# Fix guards/Limited Edition invoices marked paid with no payment record

## What was found
- INV-2026-00412 (LOUIS SOON YI XIAN, Balmoral, S$174.40) was created on 17/09/2026 when staff verified Uniforms & Guards order GP2608282034 (PayNow, proof uploaded 28/08/2026, collected 16/09/2026).
- Verifying the order creates the invoice and writes "paid S$174.40, balance 0, verified" straight onto the invoice, but never adds a payment row. The proof link is only copied into the invoice's internal notes.
- Both verification paths do this: the staff "Verify" action on Uniforms & Guards, and the automatic database step for matched Limited Edition orders.
- 63 invoices created from guards orders have no payment record (S$11,072.90 in total, 29/05/2026 to 01/12/2026). Only 1 such invoice has a payment.
- Effects: "No payments recorded" in the invoice view; these amounts are missing from the Finance journal and bank reconciliation; deleting such an invoice refunds no credit, because the refund counts payment rows; any later payment change would recalculate the invoice back to unpaid.
- The money itself is fine: each order has proof and the paid amount equals the order total.
- Separate oddity: the "Protection Set bundle adjustment" line is +S$40, so the set equals three guards plus S$40. The total matches what was paid. The plan doesn't change it.

## Plan
1. Change both verification paths so they add a verified payment to the invoice (method and proof from the order, dated the order's proof date, with the order reference). The normal recalculation then sets paid/verified, instead of writing the paid amount directly.
2. Backfill: for each of the 63 invoices, add one verified payment equal to the amount already shown as paid, using the linked order's method, proof and date. Skip invoices that already have payments. Totals and statuses stay the same.
3. Check: INV-2026-00412 shows the PayNow payment and proof; the backfilled invoices appear in the Finance journal; no invoice's paid amount or status changes; a new order verified on a test basis creates exactly one payment (rolled back).

## Technical details
- `src/services/guardsPurchaseService.ts` (~line 833): replace `amount_paid`/`status` update with a `payments` insert (status verified); keep `recalc_invoice_from_payments`.
- `_guards_auto_invoice` trigger: same change in SQL.
- Backfill migration: one idempotent insert per invoice with `notes like 'Created from guards purchase %'`, `amount_paid > 0`, and no payments, joining `guards_purchases` on `invoice_id`. Mark as bank-unreconciled so it doesn't create false bank matches.
