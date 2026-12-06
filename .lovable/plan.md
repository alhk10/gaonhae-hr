# Show Aerin's missing payment on INV-202611-0074

## What I found
- The payment is saved: PAY-202611-0114, S$87.20 PayNow, 20/11/2026, sent from /hello, proof scanned as a match and auto-verified. The invoice is verified with S$0.00 balance.
- So the money is recorded. Only the Payments box in the /access invoice preview shows it wrong ("No payments recorded", Paid S$0.00).
- The Payments box uses two lookups. A device signed in to an account reads payments directly, and the account's access rules can return nothing without an error. A device with only the /access password uses the branch-password lookup, which does return this payment. The box treats an empty or failed result as "no payments", which matches the screenshot.

## Fix
1. In the Payments box, use the branch-password lookup whenever an /access password is active. Use the direct read only when there is no password.
2. If the direct read fails or returns nothing while the invoice shows money paid, try the password lookup as well.
3. Show a "Couldn't load payments" message when loading fails, instead of "No payments recorded".
4. Check INV-202611-0074 in /access: it should list PAY-202611-0114 with S$87.20, verified, with the proof thumbnail.

## Technical details
- File: `src/components/grading-list/InvoicePaymentsList.tsx`. Order: `access_invoice_payments` when `sessionStorage.access_pw_v1` is set, then `supabase.from('payments')`. Errors are tracked so they never show as an empty list.
- No database or data changes.
