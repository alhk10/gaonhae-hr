# Duplicate payment on INV-202610-0143 (Royce Wee)

## What happened (confirmed)
- On 24/10/2026 the parent uploaded the **same PayNow transfer twice** in /hello, 32 minutes apart, from two separate chat sessions (once as a JPG, once as a PNG screenshot).
- Both proofs show the same transfer: S$904.70 paid at 21:52 on 24/10/2026, to Gaonhae Taekwondo LLP.
- The proof reader matched the amount both times and verified both automatically. Nothing checks whether a transfer has already been used, so the invoice recorded S$1,809.40 paid against a S$904.70 total.
- The extra S$904.70 became a student credit the same night. Staff then refunded S$970.10 of credit ("error"), so no credit is left. Only the invoice's Amount Paid figure is still wrong.

## Why Royce has S$65.40 credit (confirmed)
His credit history, all from 24/10/2026:
- +S$904.70: the duplicate payment, turned into credit automatically.
- +S$65.40: added by alhk10@gmail.com because his 2026 T2 invoice charged Foundation to Red instead of Little Gaonhae.
- −S$970.10: refund marked "error" by alhk10@gmail.com. This cleared both entries above (904.70 + 65.40).
- +S$65.40: the same T2 correction added again by alhk10@gmail.com.

Balance: S$65.40, which is the T2 wrong-product correction. The duplicate payment adds nothing to it. The credit stays unless the T2 correction itself was wrong.

## Wider check
- Across all invoices, this is the only case where one transfer was recorded twice.
- INV-202612-0207 (Yishun) has two payments in the same minute, but they have different bank references, so they are two real transfers.
- Three other invoices show small overpayments from separate transfers, not duplicates: INV-202611-0165 (+S$0.74), INV-202611-0217 (+S$24.98) and INV-202612-0048 (+S$21.80, already given as credit). These stay as they are.

## Fix
1. **Correct the invoice.** Mark the duplicate payment PAY-202610-0159 as rejected ("duplicate of PAY-202610-0157, same transfer"). The invoice then shows paid S$904.70 and balance S$0.00. No credit changes, because the extra credit was already removed.
2. **Block the same transfer being used twice.** When a payment proof is read, compare it with other payments that are not rejected. It counts as the same transfer when the amount matches and either the bank reference matches, or the paid time is identical and the recipient matches. Such a payment is not verified automatically; it stays pending and is marked "Possible duplicate – same transfer as PAY-xxxx".
3. **Show the warning to staff.** The Summary and payment lists show a red "Possible duplicate" badge that names the matching payment, so staff can reject it or confirm it.
4. **Stop paying an already-paid invoice in /hello.** A second session opened before the first payment finished must no longer get to submit. The payment step re-checks the balance on the server when the payment is submitted and stops with "This invoice is already paid".

## Technical details
- Data: update `payments` id `0cafa2cb-75d3-496b-9fb6-60849077fdbd` to `verification_status='rejected'` with a reason; `recalc_invoice_from_payments` recomputes the invoice. Check that `amount_paid` is 904.70 and that no new credit is created.
- New SQL helper `_payment_duplicate_of(payment_id)` using `proof_scan_details` (amount, `reference`, `paid_at`, `recipient`). Call it in the auto-verify path (`_auto_verify_scanned_submission` / `_auto_verify_invoice_payments`) to skip verification and set `proof_scan_status='duplicate'` plus a `duplicate_of` key in the details.
- Re-check `balance_due > 0` inside the /hello payment insert (`pay_public_chat_invoice` and the submit path that wrote `client_ref ...:cash:`), and lock the invoice row (`FOR UPDATE`).
- UI badge where `proof_scan_status` is already shown (Summary approvals, `InvoicePaymentsList`).
- Add a test for the duplicate rule (same ref → duplicate; different ref, same minute → not duplicate).
