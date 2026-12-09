# Manual Term 4 early payment discounts that stay put

## Goal
Staff can type their own Early Payment Discount amount directly on a Term 4 class line (create and edit invoice). Once saved, these manual discounts are never changed or removed by the system — not by quantity changes, the /hello Pay step after term start, or any automatic recalculation. This bridges the gap until automatic discounts cover everyone.

## What staff will see
- A standalone "Term 4 Early Payment Discount" line can be added to any invoice (create and edit) from the Discount category, with its own editable amount (default $10). It does not need a Term 4 class line on the invoice.
- On class lines, the Disc (−) popover's Early Payment button also gets an editable amount box.
- Saved manual discounts show a small "Manual" tag on the Discount line in the invoice dialog.
- Adding one outside the normal rules (term started, not a full term) still asks for confirmation and is logged to the superadmin override list, as today.
- Staff can still remove a manual discount themselves.

## Scope
- Applies to Term 4 2026 (any branch), standalone or attached to a class line. Other terms keep current automatic behaviour.

## Technical details
- Standalone line: make the Early Payment Discount product selectable in the Discount category for staff (manual only), saved as a negative line with `metadata.discount_kind='early'`, `manual_early=true`, `discount_term_id`=Term 4 2026 and no `discount_for_item`. Invoice totals, GST (subtotal after discount) and PDF handle it like other discount rows.
- Make sure code that assumes every early row has a `discount_for_item` (dialog grouping, PDF, refunds, coverage, `_hello_allowed_discounts`) tolerates standalone rows.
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
