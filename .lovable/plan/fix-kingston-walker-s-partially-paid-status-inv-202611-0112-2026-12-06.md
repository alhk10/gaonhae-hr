# Fix Kingston Walker's "Partially paid" status (INV-202611-0112)

## Why it still shows partially paid
- The money is all there: invoice total S$59.99, payment S$59.99 (PayNow, verified, proof scanned S$59.99), balance S$0.00.
- When the invoice lines were adjusted (a S$0.01 discount on the White shirt, bringing the total from S$60.00 to S$59.99), the Limited Edition total-recalculation step updated the total and balance but **never updated the status**, so it stayed "partially_paid".
- Uniforms & Guards shows the invoice status, so the order shows "Partially paid" too.
- This is the only invoice in the system with this mismatch (checked: no other invoice has a zero balance but an unpaid/partial status, or a paid status with a balance owing).

## Changes
1. Fix the Limited Edition total step so whenever it changes an invoice's total, it also sets the status from the balance (unpaid / partially paid / paid / verified), using the same rules as every payment recalculation.
2. Recalculate INV-202611-0112 so it becomes Paid & Verified. Amounts stay exactly as they are (S$59.99 paid, S$0.00 balance).

## Technical details
- Update `_le_invoice_total` (BEFORE UPDATE on invoices): after setting total/tax/subtotal/balance, set `NEW.status` with the same CASE as `recalc_invoice_from_payments` (skip cancelled; verified when all non-rejected payments are verified).
- Run `recalc_invoice_from_payments('f0d114cf-e784-4f59-a666-f3f2801a2363')`.
