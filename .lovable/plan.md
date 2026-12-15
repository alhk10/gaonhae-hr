# Put right the five membership overcharges

## What will change

Each of the five invoices is corrected so the membership costs its list price with GST included, and the extra amount goes straight onto the student's credit. No approval step, as you chose.

| Student | Invoice | Total now | Total after | Credit added |
|---|---|---|---|---|
| LIAM RANDHAWA | INV-202612-0369 | S$490.50 | S$486.90 | S$3.60 |
| KAI RANDHAWA | INV-202612-0370 | S$490.50 | S$486.90 | S$3.60 |
| AYDEN FU | INV-202612-0380 | S$741.20 | S$737.60 | S$3.60 |
| CLARISSA YEO | INV-202612-0420 | S$577.70 | S$574.10 | S$3.60 |
| ARYAN AQEEL MUHAMMAD ARIF | INV-202612-0439 | S$283.40 | S$274.40 | S$9.00 |

Total credited: S$23.40.

After the change:

- Each invoice stays Paid & Verified with a S$0.00 balance. The payment and its proof are not touched, so the payment still shows the amount the family actually transferred.
- The membership line shows S$40.00 (Silver S$100.00) with GST included, the same as memberships bought since 13/12/2026.
- Class fee lines, discounts and lessons on these invoices are unchanged.
- Each credit is labelled "Membership GST charged twice on Invoice #…" and is used automatically on the student's next invoice, like any other credit.
- The red "Charged … over list" badges disappear from the Membership tab.
- Each invoice's history records the correction and the reason.

## What will not change

- OLIVER ZHIHAN LIU (INV-202612-0432): already cancelled and refunded in full, so no credit.
- The 14 correct memberships.
- The two staff drafts showing membership GST as S$3.31 instead of S$3.30; the price is still S$40.00.
- No screens or rules change. The cause was closed on 13/12/2026.

## Steps

1. Trial run, undone afterwards: apply the correction to all five and confirm the totals above, a S$0.00 balance, Paid & Verified status, one credit per student, and unchanged memberships and lessons.
2. In the same trial, rescan and re-save one corrected invoice to confirm the system does not raise a second overpayment for the same S$3.60.
3. Apply the correction for real, all five together so it cannot be half done.
4. Check the Membership tab on screen: the five rows show S$40.00 / S$100.00 with no red badge, and each student's credit shows the new amount.

## Technical details

- Data change only, in one transaction.
- Per invoice: membership `invoice_items` row set to `tax_amount = round(price - price/1.09, 2)` (3.30 / 8.26), `total_amount = price`, metadata `tax_inclusive: true`, `gst_included: true`, `customer_line_total = price`; header `tax_amount` and `total_amount` reduced by the excess (3.60 / 9.00), `subtotal` adjusted to match the other GST-included membership invoices; then `recalc_invoice_from_payments`.
- Credit: `student_credits` row, type `overpayment`, `reference_id = 'auto-overpay:<invoice id>'` so `_queue_overpayment` treats it as already handled; step 2 also checks the `invoice-edit:<invoice id>` path and, if that could fire, a matching guard is added before the real run.
- `invoice_change_logs` entry per invoice with old and new amounts.
- Watch `tg_invoices_gst`, `zz_invoice_status_follows_balance` and `_membership_sync` during the trial for unintended recalculation.
