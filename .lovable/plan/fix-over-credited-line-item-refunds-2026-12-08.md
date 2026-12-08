# Fix over-credited line-item refunds

## What we found
Jayden paid S$833.85 for INV-202612-0102 but the refund credited S$872.70, which is S$38.85 too much. The refund adds GST again on lines whose total already includes GST. It also doesn't fully account for discounts.

Checked all 20 item refunds since 1 April 2026. Five were over-credited (S$136.07 in total):

| Invoice | Student credit | Should be | Over |
|---|---|---|---|
| INV-202612-0102 (Jayden Soon) | 872.70 | 833.85 | 38.85 |
| INV-2026-00135 | 584.10 | 539.55 | 44.55 |
| INV-202609-0133 | 166.17 | 153.50 | 12.67 |
| INV-202610-0042 | 488.70 | 468.70 | 20.00 |
| INV-202610-0029 | 488.70 | 468.70 | 20.00 |

The last two came from /hello, which showed a S$20 discount inside the line that the refund ignored. The other 15 refunds were correct.

## Steps
1. Fix the refund calculation so it:
   - adds GST only when the line total doesn't already include it
   - takes off discounts inside the line as well as separate discount lines
   - never credits more than was paid for that invoice, minus earlier refunds
   The same rule applies to staff refunds and /access approvals.
2. Correct the five credits by adding a negative "Refund correction" credit entry for each, with a note naming the invoice. History is kept. If a student has already spent part of the credit, the balance shows what is still owed.
3. Add tests for Jayden's case, a /hello line with a discount inside it, and a normal line where GST is added on top.

## Technical details
- `_refund_line_item`: detect GST-inclusive lines (`tax_rate < 1`, or `total_amount ≈ (unit_price×qty − line discount)×(1+rate)`) and leave out `tax_amount`. Use `metadata.customer_line_total` or `plan_discount` when present. Cap at `amount_paid − sum(previous item_refund credits for the invoice)`. Mirror the same logic in `refundLineItem` in JS.
- The data fix uses `student_credits` rows of type `adjustment`, one per affected invoice.
