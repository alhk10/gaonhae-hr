# Separate discount lines in Create Invoice

## Problem
In Create Invoice, Sibling and Early Payment discounts are still folded into the class line's "Disc" column (e.g. Black Tip 12 weeks shows $20.00 inside the line). They only get split into separate lines after saving, so staff can't see them as their own items while building the invoice.

## What changes
1. Class lines no longer auto-fill Sibling / Early Payment into their Disc field.
2. Instead, each qualifying discount appears as its own row right under the class line it belongs to:
   - "Sibling Discount" (Discount category) – negative amount, e.g. −$20.00
   - "Early Payment Discount" (Discount category) – −$10.00
   Each row has a delete button; removing the class line removes its discount rows.
3. Clicking the Disc cell on a class line opens the popover with:
   - the existing $ / % amount field (manual discount, unchanged)
   - a "Sibling discount" button — shown only when the student has an active sibling and the line has 4+ weeks
   - an "Early payment discount" button — shown only for a full 10/12-week term on or before term start
   Pressing a button adds that discount row under the line (disabled once added).
4. Changing weeks or term re-checks eligibility: a discount row that is no longer allowed is removed, and the sibling amount switches between full-term ($20, Yishun $10) and 4-week ($5).
5. Totals: Subtotal → Discount → GST → Total stays the same as today; the invoice charges the same amount.

## Technical details
- `src/components/sales/InvoiceDialog.tsx`: stop writing sibling/early values into `discount_type/discount_value` in `updateItemQuantity`/`addItem`; add child items with `discount_kind` ('sibling'|'early') and `discount_for` (parent line key), using the existing Discount-category products; extend `LineDiscountPopover` with optional `siblingAvailable/earlyAvailable/onAddSibling/onAddEarly` props.
- On save, send discount rows as their own `invoice_items` with `metadata.discount_kind` and `discount_for_item` linked to the class line id, so `_split_line_discounts` has nothing to split (no double discount). Remove `sibling_discount`/`early_payment_discount` metadata from the class line.
- Same treatment in the adjust/edit table (line 2280) so edits show existing discount lines.
- Override logging (`log_discount_override`) still fires when staff remove an eligible discount or add one outside rules.
- Update `schoolFeePlan` tests if helpers change; check in browser with a sibling student creating a 12-week invoice before term start.
