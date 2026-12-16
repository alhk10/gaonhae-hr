# Automatically verify payments that fully match

## What I found

Payments with a screenshot already verify themselves when the student is matched, the scanned amount equals the amount due to the cent and the transfer is not a duplicate. Right now no payment or submission anywhere is waiting with a matching scan.

The 8 rows in "Payments to verify" are waiting for two other reasons. None of them has a screenshot.

1. School fees (2 shown, 5 in total, S$1,209.95)
   - INV-202612-0494, INV-202612-0496, INV-202612-0495, INV-202612-0280, INV-202612-0447.
   - Staff created the invoice and the student's credit was used. The credit was correctly taken off the student's balance, but the payment was saved as a "bank transfer awaiting verification" with no proof, so it can never match a scan and waits for a manual Verify.
2. Uniforms & Guards (6)
   - MAXON SUTIONO, JVUS CHIA YUN HENG, EMMA XIN RU TAN, ETHAN TAN, HEYANG SONG, NAOMI ONG.
   - These are products on staff invoices that have not been paid yet (invoices are still unpaid or part-paid). There is no payment to verify.
   - Risk: pressing Verify on these rows today records the whole invoice as paid without any money received (for JVUS that would be S$773.90 for a S$152.60 order).

## What will change

1. Student credit used on a staff invoice
   - Saved as a Credit payment and verified immediately, in both places staff create invoices.
   - The 5 existing payments are corrected to Credit and verified. Four invoices become Paid & Verified; INV-202612-0447 stays Partially paid with S$20.00 outstanding.
   - Amounts, credit balances and invoice totals do not change.

2. Unpaid staff invoices are removed from "Payments to verify"
   - A Uniforms & Guards order on a staff invoice is listed only when there is a real payment waiting to be checked. With no payment it is not listed.
   - The 6 current rows leave the list. The invoices themselves are kept, not deleted, and stay unpaid until a real payment arrives; the order shows "Awaiting payment" with its invoice number in Uniforms & Guards.
   - The order follows its invoice: it becomes verified automatically once the invoice is fully paid and all its payments are verified (balance S$0.00).

3. Unpaid invoices cannot be verified
   - Verify is refused, on every staff path and in the database itself, when the invoice has no payment or the payments do not cover the amount being verified. Staff see "No payment has been received for this invoice".
   - Verifying an order no longer creates a payment by itself, so an invoice can never turn Paid without money recorded.
   - Recording a real payment (with proof, or cash) on the invoice remains the way to settle it.

4. Rule for everything else (unchanged, now applied on every path)
   - Verified automatically only when: invoice/student matched, recorded amount equals the amount due, scanned amount equals it to the cent, and the proof is not a duplicate.
   - Anything else stays in "Payments to verify" for staff.

## Not changed

- 25 older bank-transfer payments (10/08/2026 to 09/11/2026, S$2,229.00) have no screenshot. They cannot be checked automatically and stay for staff to verify.
- Cash payments, overpayment approvals, shortage handling and duplicate checks.

## Checks

- Trial run on a copy of each case, rolled back: credit on staff invoice, order on unpaid invoice, Verify refused on an unpaid invoice, order on invoice paid in full, part-paid invoice, duplicate proof, scan mismatch.
- Confirm the list drops from 8 to 0 and the five invoices show the right status.
- Open the staff Summary and Uniforms & Guards pages on desktop and phone.

## Technical details

- `create_access_invoice` and `InvoiceDialog.tsx` (superadmin path): insert the credit payment with `payment_method = 'credit'`, `is_verified = true`, `verification_status = 'verified'`, `verified_by = 'auto_credit'`.
- Data fix (run_sql): update the 5 payments noted "Auto-applied from student credit balance", then `recalc_invoice_from_payments` for each invoice.
- New trigger on `invoices` (after status/balance change): when status is `verified`/`paid` with balance 0 and no pending payment, set linked `guards_purchases` with `payment_method = 'invoice'` and `sale_status = 'pending_verification'` to `verified`.
- `_guards_record_payment`: skip when `payment_method = 'invoice'`.
- New before-update guard on `guards_purchases` and the school-fees verify RPC: refuse `verified` when the linked invoice has no non-rejected payment or its counted payments are below the order/invoice amount (bypassed only by the invoice-follows trigger).
- `SummaryTab.tsx`: exclude `payment_method = 'invoice'` guards rows from `payApprovals`; Uniforms & Guards tab shows "Awaiting payment".
- Tests: SQL rollback test in `supabase/tests/`, small unit test for the list filter; AGENTS rule and memory note updated.
