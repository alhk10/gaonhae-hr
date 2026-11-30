# Keep the Early Payment Discount button

## Why it is missing
Term 4 2026 has already started (today is 30/11/2026), so the Early Payment Discount isn't added automatically, and its button only shows when the rule allows it. That's why the Disc pop-up shows only % / $.

## Change
1. On every class line with a term, the Disc pop-up always shows an **Early payment discount ($10.00)** button, even after the term has started or when fewer weeks are paid. The button is hidden once the discount is added.
2. If it is within the rule (full 10/12-week term, paid on or before the term start), it is added straight away as its own line.
3. If it is outside the rule, staff see a confirmation explaining why, e.g. "Term already started" or "Not a full term". Confirming adds the line, and the override is logged to the Superadmin dashboard and to Hp97533488, like other discount overrides.
4. The Sibling Discount button follows the same pattern. It shows whenever the student has a sibling, and asks for confirmation when outside its rules (under 4 weeks, or already used this term).
5. A manually added discount stays when weeks are changed, and is only removed with its delete button.

## Technical details
- `src/components/sales/InvoiceDialog.tsx`: store `early_start`/`term_weeks` on all class lines (already done). Change `earlyAvailableFor` to return $10 (EARLY_PAYMENT_DISCOUNT) whenever `early_start` exists and no early discount is on the line. `setLineExtra` checks `earlyPaymentDiscountFor` / `siblingAmountFor`, and if outside the rule opens the existing `setDiscountWarn` confirmation and calls `logDiscountOverride`.
- Manually forced lines set an `early_forced`/`sibling_forced` flag so `updateItemQuantity` doesn't remove them.
- The DB split trigger and `/hello` validation are unchanged. Staff invoices already allow overrides.
