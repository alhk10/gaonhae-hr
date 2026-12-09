# Manual Term 4 early payment discounts that stay put

## Goal
Staff can type their own Early Payment Discount amount directly on a Term 4 class line (create and edit invoice). Once saved, these manual discounts are never changed or removed by the system — not by quantity changes, the /hello Pay step after term start, or any automatic recalculation. This bridges the gap until automatic discounts cover everyone.

## What staff will see
- In the Disc (−) popover on a class line, the Early Payment button gets an editable amount box (default $10), for both new and existing invoices.
- Saved manual discounts show a small "Manual" tag on the Discount line in the invoice dialog.
- Adding one outside the normal rules (term started, not a full term) still asks for confirmation and is logged to the superadmin override list, as today.
- Staff can still remove a manual discount themselves.

## Scope
- Applies to Term 4 2026 class lines (any branch). Other terms keep current automatic behaviour.

## Technical details
- Mark manual lines with `metadata.manual_early = true` on the split early Discount row (and on `early_payment_discount` metadata passed to `_split_line_discounts`, which copies the flag onto the new row).
- `InvoiceDialog.tsx`:
  - Create mode: amount input in `LineDiscountPopover` for early; set `early_forced`/`early_manual` so the quantity-change auto-recompute (around line 1222) skips the line.
  - Edit mode: `addEditDiscount(item,'early', amount)` with custom amount; skip any auto-removal for rows with `manual_early`.
  - Show "Manual" badge on rows with the flag.
- `hello_apply_prepay_discount`: never remove or re-add early rows flagged `manual_early`; `hello_revert_prepay_discount` and the 30-min stale cleanup leave them untouched.
- Audit other server paths that delete/rebuild discount rows (invoice edit save, `_impl_invoice_limited_edit`, `_hello_allowed_discounts` checks on /hello re-submit) and preserve flagged rows.
- Log each manual add via existing `log_discount_override`.
- Rollback test: create invoice with manual Term 4 early line, change quantity, run prepay apply/revert after term start → line unchanged.
- Add AGENTS.md rule: manual early discount rows (`metadata.manual_early`) are never modified by automatic discount logic.
