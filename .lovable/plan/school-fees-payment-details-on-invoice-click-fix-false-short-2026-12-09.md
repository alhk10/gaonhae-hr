# School Fees: payment details on invoice click + fix false "Short" badge

## What I found (INV-202612-0100, JORDAN HAO WEN LIM)
- Invoice total S$599.50. Two payments, both verified:
  - PAY-202612-0116 — S$559.50 via /hello (screenshot read S$559.50)
  - PAY-ACC-…561763 — S$40.00 added by Balmoral staff in /access
- Invoice correctly shows Amount Paid S$599.50, Balance Due S$0.00.
- The School Fees row still shows "Short S$40.00" because the badge compares only that row's own screenshot amount (plus extra screenshots on that row) with the invoice total. A second payment recorded separately on the same invoice is never counted.
- Same cause affects any School Fees row where the balance was paid by a separate payment (staff-recorded top-up, second /hello payment, student credit). It also feeds the "mismatch" highlight and the overpay/short actions on that row.

## Changes
1. Short/Overpaid badge counts all payments on the invoice
   - For a row linked to an invoice: paid = this row's screenshot amount(s) + every other non-rejected payment on that invoice (not double-counting this row's own payment).
   - Rows with no invoice keep today's behaviour.
   - Badge clears once the invoice is fully paid; a real shortfall still shows the true remaining amount.
2. Invoice number click shows payment details
   - In the School Fees invoice preview, show the same Payments panel used elsewhere in /access (each payment, method, date, amount, status, proof, balance due) under the invoice PDF.
3. Broad check
   - Before release, list every School Fees row that currently shows Short/Overpaid and confirm which ones clear after the fix and which remain genuine; report the list.
   - Check Grading, Competition and Uniforms & Guards badges for the same single-payment comparison and fix them the same way if found.

## Technical details
- SQL: update `_school_fees_list_all` `paid_total` to add `sum(payments.amount)` for `invoice_id` where `verification_status <> 'rejected'` and `id <> payment_id`. `get_public_school_fees_list` wraps it, so no frontend type change; `schoolFeesPaidDiff` unchanged.
- Frontend: `SchoolFeesTab.tsx` renders `InvoicePaymentsList` with `previewInvoiceId`, `reloadKey={invoiceRefresh}`, balance from the loaded detail, currency by branch country.
- Audit query run via a migration-free read using the same expression (direct call to the internal function is not permitted from the read tool, so the audit runs inside the updated function's output).
- Add a small test for the paid-total rule (row screenshot + other invoice payments = invoice total → no shortage).
