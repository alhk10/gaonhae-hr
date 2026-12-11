# Membership prompt when paying

## What changes (Singapore branches, students without a 2027 membership yet)
- **Paying outstanding invoices:** tapping Pay on an outstanding invoice (single or "Pay all") first shows the 2027 Annual Membership prompt. If the student picks a tier, it is added as a line on the 2027 Term 1 class invoice being paid (or on the first one in the list), and the totals update before payment. "Later" goes straight to payment unchanged.
- **Paying for a term (Pay School Fees):** after choosing the class package and pressing Continue, the same prompt appears. A chosen tier is added to the cart, so it goes on the same new invoice as the term fees. "Later" continues without it.
- Prompt shows four cards with price (GST included) and a short line each:
  - Basic — S$40 (S$10 per remaining 2027 term): annual membership.
  - Silver — S$100: Basic + 1 private lesson, use in first term.
  - Gold — S$150: Basic + 2 private lessons, use in first 2 terms.
  - Platinum — S$200: Basic + 4 private lessons, use within the year.
  - Buttons: Add membership (disabled until a tier is picked) and Later.
- **If they don't pay:** a membership added this way is removed again when they leave the payment screen without submitting payment (Back, closing the page, or after 30 minutes unpaid), so the invoice returns to its original lines and totals. Once payment is submitted, it stays.
- "Later" hides the prompt for that student until the next /hello visit; it never blocks payment.
- Not shown for Australian branches, for students who already have a 2027 membership, or for invoices/terms not in 2027.
- The existing after-Term-1-paid popup stays.

## Technical details
- Refactor `MembershipPopup.tsx` into a reusable `MembershipChoiceDialog` (open, prices, onPick(tier), onLater); concise perks from `MEMBERSHIP_TIERS`.
- New RPC `hello_membership_offer(p_session_id, p_student_id)` returning eligible + options (country SG, no `student_memberships` 2027 row, no unpaid membership line already on an invoice).
- New RPC `hello_add_membership_to_invoice(p_session_id, p_student_id, p_invoice_id, p_tier)`: validates session and that the invoice belongs to the student, is unpaid and has a 2027 class line; inserts the membership line the same way `hello_add_membership` does and recalcs. `_membership_from_item` creates the membership record as today.
- `startPayInvoices`: if offer eligible and an invoice in the list has a 2027 class line, open the dialog first; on pick call the RPC, refetch invoices, then continue to `pay_invoice` (prepay-discount logic unchanged).
- `handleFeesContinue`: if offer eligible and the cart's term is 2027, open the dialog; on pick append the membership product (price from `membershipPrice`) to the cart; confirm `submit_public_chat_invoice` accepts it at that price and adjust its validation if not.
- Revert: store the added line in a snapshot (reuse the `hello_prepay_adjustments` pattern: session, student, invoice, added item id). New `hello_revert_membership_line(p_session_id, p_student_id, p_invoice_id)` deletes that line (and any `student_memberships` row `_membership_from_item` made from it) and recalcs. Called from the same leave-`pay_invoice` effect and `pagehide` beacon as `revertPrepayDiscount`; the existing 30-minute stale cleanup also reverts unpaid membership snapshots. Snapshot cleared on successful payment submit.
- Term-fee cart path needs no revert: the membership only joins the invoice when the cart is submitted.
- Test: pick/Later on both paths with a Singapore test student; one membership max per student (existing unique rule).
