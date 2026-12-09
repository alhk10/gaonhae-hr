# Early payment discount when paying a staff-made term invoice in /hello

## What changes for families
- When a family opens Pay on an outstanding class-fee invoice that staff created in /access, and today (Singapore time) is on or before that term's start date, the invoice gets an Early Payment Discount line if it has none yet.
- The discount follows the existing rule: only for a full-term class line (10/12 weeks), same amount as today ($10, plus the extra 2027 $10 line for 2027 terms paid by 31/12/2026).
- The pay screen shows the lower total straight away, so the family transfers the right amount.
- If the family does not finish paying (presses Back, closes the pay screen, or leaves /hello), the discount line is removed and the invoice goes back to its original total.
- If the family pays after the term start date and the invoice still has an Early Payment discount (including the extra 2027 line), those discount lines are removed and the total goes back up before they pay. This is reverted the same way if they don't finish paying.
- Invoices that already have an Early Payment discount and are paid on or before the term start date, and part-term lines, are left unchanged.
- Once the proof is submitted, the discount stays for good, and the usual auto-verify then compares the proof with the discounted total.

## Technical details
- New session-validated RPC `hello_apply_prepay_discount(session_id, invoice_ids)`: for each invoice of the matched student, finds Classes lines with a term where `today_sgt <= term.start_date`, full term, and no `invoice_items` with `metadata.discount_kind in ('early','early_2027')` linked via `discount_for_item`; inserts the discount line(s) through the existing `_split_line_discounts` path with `metadata.prepay_pending = true` and `prepay_session_id`; recalculates subtotal/tax/total (`_gst_inclusive`, `_tax_floor`) and calls `recalc_invoice_from_payments`. Returns the updated invoices.
- New RPC `hello_revert_prepay_discount(session_id, invoice_ids)`: deletes lines with `prepay_pending = true` and restores `prepay_removed` lines for that session, then recalculates.
- `pay_public_chat_invoice`: on success, clears `prepay_pending` on lines for those invoices (making the discount permanent); idempotent via existing `client_ref`.
- Safety net without cron: `hello_apply_prepay_discount` and the /hello invoice list first remove any `prepay_pending` lines older than 30 minutes with no payment, so an abandoned tab never leaves a discount behind.
- Frontend: `startPayInvoices` in `PublicHelloChat.tsx` calls apply and uses the returned totals; Back/leaving the `pay_invoice` step and `beforeunload`/`pagehide` (via `navigator.sendBeacon`-style fire-and-forget RPC) call revert; successful payment skips revert.
- /access staff paths are not changed.
- Tests: SQL rollback test (apply on pre-start full-term invoice adds line; second apply does nothing; revert restores total; after start date existing early lines are removed and restored on revert; paid submit keeps line) plus a unit test for the eligibility helper.
