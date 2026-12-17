# Why "Paid" showed an amount when nothing was paid

## What I found

**The "Paid" figure on these rows was never money received.** On every row of "Payments to verify", the figure labelled "Paid" is filled with the order's own total (what the order is worth), not with payments recorded against the invoice. So an order with no payment at all still read "Paid S$30.00".

Checked against the live records for the six orders that were listed:

| Student | Invoice | Order total (shown as "Paid") | Invoice total | Actually received | Still owed |
|---|---|---|---|---|---|
| NAOMI ONG | INV-202612-0240 | S$239.80 | S$239.80 | S$0.00 | S$239.80 |
| HEYANG SONG | INV-202612-0298 | S$207.10 | S$207.10 | S$0.00 | S$207.10 |
| ETHAN TAN | INV-202612-0435 | S$30.00 | S$30.00 | S$0.00 | S$30.00 |
| EMMA XIN RU TAN | INV-202612-0447 | S$30.00 | S$30.00 | S$10.00 (credit) | S$20.00 |
| MAXON SUTIONO | INV-202612-0527 | S$30.00 | S$30.00 | S$0.00 | S$30.00 |
| JVUS CHIA YUN HENG | INV-202612-0528 | S$152.60 | S$773.90 | S$0.00 | S$773.90 |

- None of the six has a payment screenshot. Five have no payment at all; EMMA has S$10.00 of student credit only.
- The invoices themselves are correct: they show unpaid (or partially paid for EMMA). Only the label on this list was wrong.
- "Item · Matched" on the row means the order is matched to a student. It does not mean a payment matched.
- JVUS's row showed S$152.60 because that is the uniform order only; the invoice it sits on is S$773.90.

**Why these rows were listed at all:** this is the fault corrected in the last change. Orders created from a staff invoice were listed for verification even with no payment. The records now mark all six as "no payment waiting".

**Which screen the screenshot is from:** you said the superadmin dashboard. I checked that dashboard's sections one by one. The row in the screenshot (date, "Guards" tag, name, branch, invoice number, "Request Verify guards payment", "Item · Matched", with All / Guards tabs above) is drawn by only one screen in the app: the **Payments to verify** card on the staff page (/access) Summary. The superadmin dashboard's own submissions list has a different layout and leaves out orders that already have an invoice, so it cannot produce these rows. The live site's staff page already uses the new rule. So I can't reproduce these rows on the superadmin dashboard from here. The first step of the work is therefore to open both screens as you see them and confirm where the six orders still appear; if a page was left open from before the change, a full reload clears them.

**Same mislabel elsewhere:** the superadmin list of unmatched submissions fills "Paid" the same way, with the amount on the submission (what the parent entered or the order total), not with a recorded payment.

## What I propose to change

0. **Confirm the screen first.** Load the superadmin dashboard and the staff page fresh and check whether any of the six orders is still listed; fix that screen with the same "Awaiting payment" rule if so.
1. **Stop calling it "Paid" unless money is recorded.** On "Payments to verify" (staff page) and the superadmin submissions list:
   - Order or submission amount is labelled **Amount** (for /hello submissions with a screenshot: **Amount stated**).
   - **Scanned** and **Difference** stay as they are, compared with that amount.
2. **Show the real invoice figures when the row has an invoice:** **Invoice total**, **Paid** (payments actually recorded, excluding rejected ones) and **Balance due**. A row like EMMA's would read: Amount S$30.00 · Invoice total S$30.00 · Paid S$10.00 · Balance due S$20.00.
3. **Rename "Item · Matched"** on these rows to **Student matched**, so it is not read as a payment match.
4. **Check the remaining screens that show these orders** (branch dashboard Uniforms & Guards approvals, superadmin submissions list) for the unpaid-staff-invoice rule, and apply the same "Awaiting payment" treatment if any still lists them.

No invoice, payment or order records change. Nothing is deleted.

## Technical details

- `SummaryApprovalRow.tsx` passes `paid={amount}` where `amount = r.amount ?? r.total`; `UnifiedSubmissionApprovals.tsx` passes `paid={row.amount}` (guards adapter: `money(r.total)`). Both feed `ApprovalMoney`, which prints the "Paid" label.
- Add an optional `amount`/`amountLabel` to `ApprovalMoney` (difference computed against it when `paid` is absent); keep existing callers that pass real paid totals unchanged (`OverpaymentRequestsList`, `AccessExtraApprovals`, `PaymentShortageList`, `NotificationsList`).
- Extend `get_public_guards_purchase_list` with `invoice_total`, `invoice_paid`, `invoice_balance` (paid = non-rejected payments via the same counted amount used by `recalc_invoice_from_payments`); other sources already carry or can read invoice figures through their list functions — add only where the row has an invoice.
- Step 4 is a read-first check of `PublicGuardsPurchaseApprovals.tsx` and the guards adapter's `fetch`; reuse `orderNeedsVerification`/`orderAwaitingPayment`.
- Tests: a small test for the label/difference rule; stubbed desktop and phone checks of both lists with an unpaid, a part-paid and a screenshot-paid row.
