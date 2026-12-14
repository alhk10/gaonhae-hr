# Membership GST: the same price separately or with term fees

## Required outcome

Membership prices already include GST. Basic costs S$40 before proration, Silver S$100, Gold S$150 and Platinum S$200, whether bought separately, added to a new term payment, or paid alongside an outstanding term invoice. Never add another 9% to membership. Term fees keep their existing pricing and GST rules.

## What the checks confirmed

- The current /hello cart calculation and membership-adding functions treat membership as GST-included.
- The latest combined invoice checked, INV-202612-0468, has a S$40 membership and a S$497.80 total: S$420 net class fees + S$37.80 class GST + S$40 membership. Its S$41.10 GST figure includes S$3.30 already inside the membership; that is not an extra charge.
- Standalone Platinum invoice INV-202612-0467 totals S$200, with GST already included.
- Older combined invoice INV-202612-0439 charged S$283.40 for S$160 class fees plus S$100 Silver membership. The correct total under the stated rule is S$274.40; S$9 extra GST was added to membership.
- Staff draft INV-202612-0450 totals S$43.60 for Basic, rather than S$40.
- The staff invoice creation preview and shared invoice creation service currently apply one invoice-wide tax mode to every item. They do not independently protect membership prices when class fees have GST on top.

These checks establish historical overcharges and a remaining staff creation risk. They do not establish a new overcharge in the current /hello checkout. The first implementation step will reproduce the reported payment screen and distinguish a real extra charge from an unclear GST breakdown.

## Build order

### 1. Reproduce and trace all membership payment paths

Check standalone membership, a new term checkout, adding membership to an unpaid invoice, and paying membership on its own invoice alongside a part-paid term invoice. Compare the screen, saved lines, header total, balance due and payment amount. Check the published screen against the current preview to identify an older screen version if applicable.

Use existing records read-only; use rolled-back trials or isolated fixtures for saves. Do not make real payments or alter a family's invoice to test.

### 2. Protect membership in staff creation and any remaining affected saves

Make Singapore 2027 membership a GST-included line independently of the rest of the invoice. Resolve the product's membership identity from the saved catalogue, rather than trusting a browser flag. Apply the same rule to the staff preview, signed-in staff save and password-only staff save. Trace other reachable invoice creation operations and change only those that can create these membership lines incorrectly.

Preserve class discounts, class GST-on-top through 31/12/2026, scheduled 2027 pricing, membership proration, exemptions and explicit non-membership tax overrides. Editing an invoice must not turn an inclusive membership back into an exclusive line.

### 3. Make the family-facing breakdown unambiguous

Show membership as “GST included”. In mixed payments, label GST added on top as applying to term fees, while keeping the statutory total-GST figure accurate in the invoice. Do not hide GST inside membership or describe membership as tax-free.

Keep the amount shown before payment, the saved invoice and the amount requested for payment consistent. Ensure Back and the timed clean-up restore both membership and early-discount adjustments without changing the original charge.

### 4. Report existing overcharges without silently changing them

Re-query every Singapore 2027 membership line and classify genuine overcharges separately from inclusive-GST display differences, refunded/cancelled lines, proration and deliberate staff overrides. Produce an invoice-number summary with the charged amount, correct amount and excess.

Do not automatically rewrite paid invoices, issue credits, change payments or repair existing drafts as part of this plan. Existing overcharges remain for explicit staff review, consistent with the previously saved instruction.

### 5. Verify the complete flow

Add regression tests for each rule and use rolled-back database trials for each reachable save path. Exercise /hello and the staff creation/edit screens in the browser, including password-only staff access. Check invoice views and PDFs display the same final amount, then run the relevant tests and check the latest build result.

## Acceptance examples

- Basic alone: S$40, never S$43.60.
- S$100 GST-exclusive class fees + Basic: S$100 + S$9 + S$40 = S$149, never S$152.60.
- S$160 GST-exclusive class fees + Silver: S$160 + S$14.40 + S$100 = S$274.40.
- Adding membership increases the amount due by exactly the membership price, regardless of whether its invoice is separate.
- All four tiers, Basic proration and class discounts preserve this rule.
- Existing correct invoices remain unchanged; historical overcharges are reported, not automatically credited.

## Technical details

- Review `helloCartTotals`, `PublicHelloChat`, membership choice/payment displays, `InvoiceDialog`, `invoiceService`, and mixed-line edit helpers.
- Validate `submit_public_chat_invoice`, `hello_add_membership`, `hello_add_membership_to_invoice`, `_membership_own_invoice`, prepay adjustment/reversion, and the staff save functions reached by the application.
- Store the line's inclusive tax mode consistently and derive invoice subtotal/tax/total from per-line tax modes. Keep inclusive membership GST inside its price, not in the exclusive taxable base.
- Add tests beside the existing membership and invoice calculation tests, plus saved rolled-back SQL trials. Cover new and existing invoices, linked discounts, all tiers, separate/combined payments and both staff access paths.
- No new tables or columns are proposed. Update the project architecture rule only if the implementation introduces a new shared calculation contract.
