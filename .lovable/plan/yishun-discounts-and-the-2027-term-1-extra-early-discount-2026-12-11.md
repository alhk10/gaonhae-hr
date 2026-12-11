# Yishun discounts and the 2027 Term 1 extra early discount

## Rules after the change
| Discount | Yishun | Other branches |
|---|---|---|
| Early payment (full term, paid on or before term start) | $5 per child | $10 |
| Sibling (full term) | $10 per child (unchanged) | $20 (unchanged) |
| Extra 2027 early discount | $10 | $10 |

The extra 2027 discount applies only to a **full 2027 Term 1** paid on or before 31/12/2026. Today it is applied to any 2027 term, so Terms 2 to 4 will stop getting it.

## What will change
- New invoices in /access, Pay School Fees and /hello use these amounts, and /hello checks them on the server.
- Unpaid invoices that already have a discount line that no longer fits are corrected: Yishun early lines go from $10 to $5, and extra 2027 lines on Terms 2 to 4 are removed. Paid or verified invoices and manual early lines are left alone. Each correction is logged in the invoice history.

## Technical details
- `src/utils/schoolFeePlan.ts`: add `EARLY_PAYMENT_DISCOUNT_YISHUN = 5` and `earlyDiscountForBranch(branch)`. `earlyPaymentDiscountFor` takes the branch and adds `EARLY_2027_EXTRA` only when the term is 2027 Term 1. Update callers in `InvoiceDialog`, Pay School Fees and /hello.
- Mirror in SQL: `_split_line_discounts`, `_hello_allowed_discounts`, `hello_apply_prepay_discount` (Yishun early 5, extra only for 2027 Term 1).
- Data fix for unpaid or draft invoices, skipping `metadata.manual_early`, with an `invoice_change_logs` row each, then recalculate totals.
- Update `schoolFeePlan` tests for Yishun early $5, the 2027 Term 1 extra, and no extra on 2027 Term 2.
