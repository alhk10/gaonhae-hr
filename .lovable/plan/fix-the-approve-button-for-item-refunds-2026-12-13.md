# Fix the Approve button for item refunds

## What I found

The two requests in your screenshot (JAYDEN YI FENG SOON, INV-202612-0319 and OLIVER ZHIHAN LIU, INV-202612-0432) cannot be approved. The button does run, but the approval is refused every time and nothing changes.

**Cause 1 – discount lines were ticked together with the class line.**
Both requests list the class line plus its Early Payment / Sibling discount lines. On approval the class line is refunded first, which already closes its discount lines. The next line in the request is one of those discounts, the system answers "This item has already been refunded", and the whole approval is cancelled. Requests that include only normal lines still approve (17 approved so far, none with a discount line).

**Cause 2 – once unblocked, the credit would be too small.**
These lines store the class amount already reduced by the discount, and the refund takes the discount off a second time:

| Invoice | Paid | Credit today's rule would give | Correct credit |
|---|---|---|---|
| INV-202612-0319 | S$561.35 | S$521.35 | S$561.35 |
| INV-202612-0432 | S$1,182.65 | S$1,162.65 | S$1,182.65 |

15 paid invoices carry this pattern (for example INV-202612-0001, 0029, 0369, 0380, 0420). None has been refunded yet, so no family has been short-credited.

**Related problems on the same path**

- The signed-in superadmin approval screen hits the same refusal, but there it stops halfway: the class line is refunded and credited, then the error appears and the request stays "pending".
- The Refund as Credit window lets staff tick a discount line on its own and shows a negative amount for it; the amount shown for a class line ignores its discounts.
- Refunding only a membership line (while the rest of the invoice stays) leaves the membership on the student's record. In OLIVER's request the whole invoice is refunded, so his membership is removed correctly.

Nothing has been changed yet: both invoices are still fully paid, no credit was issued.

## What will change

1. **Approval works for the two waiting requests.** Discount lines in a request are treated as part of their class line and no longer block the approval. Expected results: JAYDEN gets S$561.35 credit and INV-202612-0319 is cancelled; OLIVER gets S$1,182.65 credit, INV-202612-0432 is cancelled and his 2027 Basic membership is removed. I will not approve them myself — you press Approve after the fix.
2. **Correct credit amount.** A discount is taken off once only, whichever way the line stored it. The credit can never exceed what was paid (unchanged).
3. **Same fix on the superadmin approval screen**, so an approval is never left half done.
4. **Refund as Credit window.** Discount lines are shown under their class line and cannot be ticked separately; the amount shown for a class line is what will actually be credited. New requests contain only real lines.
5. **Membership follows the refund.** Refunding a membership line removes the membership from the student's record straight away.
6. **Clear message when an approval is refused.** The reason stays on screen in plain words instead of a short pop-up that is easy to miss on a phone.

## Checks

- Trial runs that are rolled back (nothing saved): approve both waiting requests and confirm the credit amounts, cancelled invoices, removed lessons and membership; a part refund (4 of 12 weeks) with discounts; a request listing discount lines first; a refund of a membership line only.
- Tests for the credit amount using the INV-0319 and INV-0432 figures and the existing cases.
- On screen in /access with the all-branch password: open Refund as Credit on an invoice with discounts and confirm the window; the Approve confirmation is opened but not confirmed, so your two requests stay for you to decide.

## Technical details

- `access_invoice_item_refund_decide`: skip ids whose row has `metadata.discount_for_item` when the parent is in the request or already refunded; skip already-refunded rows instead of raising; process parents before children.
- `_refund_line_item` / `_line_refund_gross` and the mirror `lineRefundGross` (`src/utils/lineRefundAmount.ts`): exclusive branch uses `least(total + linked discount, customer_line_total)` instead of subtracting the linked discount from `customer_line_total`. Call `_membership_sync(student)` at the end of `_refund_line_item`.
- `refundLineItems` (`invoiceRefundService.ts`): same filtering/order as the SQL; `refundLineItem` runs `_membership_sync` equivalent via existing RPC if available, otherwise the superadmin path is switched to a SECURITY DEFINER wrapper around `_refund_line_item` so it is one transaction.
- `submit_public_refund_request` and `RefundAsCreditDialog.tsx`: drop discount-row ids; dialog groups rows by `discount_for_item` and previews with `lineRefundGross`.
- `PendingApprovalsList.tsx`: longer-lived error toast with the refusal reason.
- `supabase/tests/item_refund_discount_lines.sql` rolled-back trial; AGENTS.md item-refund rule updated.
