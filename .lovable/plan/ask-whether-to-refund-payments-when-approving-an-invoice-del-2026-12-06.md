# Ask whether to refund payments when approving an invoice deletion

## What changes
When the Superadmin or Hp97533488 approves an invoice deletion and the invoice has payments, a short prompt appears first:

```text
Delete INV-…  ·  Paid S$X
( ) Refund S$X to the student as credit
( ) Delete without refund
[Cancel]  [Approve deletion]
```

- **Refund as credit**: works like it does now. The student gets one credit for the amount paid.
- **No refund**: payments are removed and no credit is added. The approval record notes "no refund".
- If the invoice has no payments, the prompt doesn't appear and approval goes through as it does now.
- Either way, linked grading, competition, seminar, uniform, guard and Limited Edition orders are still cancelled, and stock is still returned.
- The approval list shows whether a refund was given and how much.

## Technical details
- Add `p_refund boolean DEFAULT true` to `_delete_invoice_with_refund`, `access_invoice_deletion_decide` and `superadmin_invoice_deletion_approve`. When false, skip the `student_credits` insert and set `credit_amount = 0`. Add a `refund_choice` column (`credit` / `none`) to `invoice_deletion_requests`.
- The paid amount shown in the prompt comes from a read of the invoice's non-rejected payments (`_payment_counted_amount`).
- UI: a confirm dialog in `PendingApprovalsList.tsx` (for /access Summary) and the Superadmin approval section, passing `p_refund`.
- Extend the rollback SQL test so a no-refund deletion leaves zero credits.
