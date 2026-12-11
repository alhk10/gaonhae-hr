# Skip the membership prompt when an invoice already has a membership line

## What changes
- If any outstanding invoice being paid already has a membership line (added by staff or earlier), /hello doesn't show the membership prompt. Pay or Pay now goes straight to payment.
- That counts any line for a 2027 membership product, and any custom line with "membership" in its description.
- If the family leaves without paying, a staff-added membership line, its price and the invoice details stay exactly as they are. Only a membership added through the /hello prompt itself is ever removed.
- Pay School Fees (new term invoice) is unaffected, because a new cart has no existing lines.

## Technical details
- `PublicHelloChat.tsx` `startPayInvoices`: before opening `MembershipChoiceDialog`, skip it if any invoice item has `metadata.membership_tier`, a `product_metadata.membership_tier`, or a description matching `/membership/i`.
- `hello_membership_offer` stays as is. A staff membership product line already creates a `student_memberships` row, which makes the student ineligible.
- `hello_add_membership_to_invoice`: also refuse when the invoice already has a membership line (product metadata `membership_tier`, or a description ILIKE '%membership%').
- Revert safety: `_membership_adj_revert` deletes only the item ids recorded in `hello_membership_adjustments` (lines added through /hello). Check that a staff line is never recorded there, and that the prepay revert's restored totals include staff lines, since its snapshot is taken after them.
- Check (changes undone afterwards): an invoice with a staff membership line gets no prompt and no line removed after Back; a custom "Membership" line also gets no prompt; the server refuses adding a second one.
