# 2027 Annual Membership (Singapore branches)

## What families and staff will see
- **/hello pop-up**: once a student's 2027 Term 1 class fees are paid and they have no 2027 membership yet, /hello shows a "2027 Annual Membership" pop-up with four choices:
  - Basic: $40 (Term 2 joiner $30, Term 3 $20, Term 4 $10)
  - Silver: $100, includes 1 private lesson to use within Term 1
  - Gold: $150, includes 2 private lessons to use within Terms 1–2
  - Platinum: $200, includes 4 private lessons to use within 2027
  - All prices include GST. Only Basic is prorated; Silver, Gold and Platinum are always full price.
- **Payment**: the chosen membership is added as a new line on the student's existing 2027 Term 1 invoice. The invoice then shows the extra balance, and the family pays it through the usual proof upload. Auto-verification and the invoice status work the same way as now.
- **Pay Term Fees in /hello**: the membership choice appears at checkout when the 2027 term invoice is created, so the fee and the membership go on one invoice.
- **/access invoices**: staff can add a membership line from the same four products; the price follows the proration rule.
- **Private lessons**: Silver, Gold and Platinum create a private lesson balance with an expiry date (end of Term 1, end of Term 2, or end of the year). Staff see the remaining balance and expiry on the student's profile and in Attendance, and marking a private lesson used takes one off the balance.
- **Prepayment price lock**: 2027 Term 1 class fees invoiced on or before 31/12/2026 (SGT) are charged at today's prices, not the new 2027 fees. From 01/01/2027, new Term 1 invoices use the new fees. This applies in /hello, Pay School Fees and /access invoices.
- **Existing unpaid 2027 Term 1 invoices**: every Singapore 2027 Term 1 invoice with nothing paid yet is repriced to today's fees, and its discount lines and GST are recalculated. Paid or part-paid invoices are left unchanged. Before saving, you get a list showing each invoice's old and new total.
- **Extra early discount**: full-term (10/12-week) 2027 class fees paid before 31/12/2026 get an additional "2027 Early Payment" −$10 line, on top of the usual $10 Early Payment discount, for all 2027 terms paid before that date.

## Steps
1. Create four Membership products (Singapore branches, GST-inclusive) and a "2027 Early Payment" discount product.
2. Add database rules: membership price by joining term, one membership per student per year, a lesson balance and expiry from the tier, and the extra early discount check in the shared /hello and /access discount validation.
3. Build the /hello pop-up, slot it into the login pop-up order after School Fees, and add the membership to the existing Term 1 invoice.
4. Add the membership option in /access invoice creation and the private lesson balance display.
5. Lock prepaid 2027 Term 1 fees to today's prices until 31/12/2026.
6. Reprice existing unpaid 2027 Term 1 invoices (list old and new totals first).
7. Add tests for proration, tier prices, lesson expiry and the 31/12/2026 discount cutoff.

## Technical details
- Products in the `Membership` category with `metadata.membership_tier` (basic|silver|gold|platinum), `private_lessons`, and `expiry_rule` (term1|term2|year).
- SQL `_membership_price(student, year)` = Basic: 10 × terms remaining from the student's first 2027 term; other tiers fixed. Mirrored in `src/utils/membership.ts`.
- RPC `hello_add_membership(session, tier)` checks the validated session, that Term 1 2027 is paid, and that no membership exists, then inserts the line into the existing invoice and calls `recalc_invoice_from_payments`.
- Private lessons are stored as `entitlements` rows (lesson type Private, `valid_until` from `expiry_rule`), so the current lesson charging trigger consumes them.
- Extra discount: a separate negative line (`metadata.discount_kind='early_2027'`) allowed by `_hello_allowed_discounts` and the /access auto-discount only when the invoice is a full-term 2027 class line paid, or the invoice is dated, on or before 31/12/2026 SGT.
- Price lock: `_product_term_price` / `get_term_unit_prices` and `src/utils/termPrice.ts` skip the scheduled `product_term_prices` row for 2027 Term 1 when the invoice date is on or before 2026-12-31 SGT, so they fall back to the current branch or default price. The GST mode still follows the term (`taxInclusiveFor`). Existing invoices are not repriced.
- Repricing: a one-off update of class lines on SG invoices with status in draft/sent/unpaid and no non-rejected payments, for 2027 Term 1 terms; unit price set from the locked price; discounts are re-split and `recalc_invoice_from_payments` runs per invoice.
- Unique index on (student_id, membership year) prevents duplicate memberships.
