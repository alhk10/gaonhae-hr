# Early payment / Sibling buttons when editing an invoice

## Problem
When adjusting a saved invoice (e.g. INV-202611-0452), the Disc pop-up on a class line shows only % / $. The Early payment and Sibling buttons were only added to Create Invoice.

## Change
1. In edit mode, the Disc pop-up on a class line with a term shows **Early payment discount ($10.00)**. It also shows **Sibling discount** when the student has a sibling. A button is hidden when that discount line already exists for the class line.
2. Tapping a button adds a separate Discount line under the class line, e.g. "Early Payment Discount −$10.00", with its own delete button.
3. Outside the rules (term already started, not a full term, under 4 weeks for sibling), staff confirm an override first. The override is logged to the Superadmin dashboard and to Hp97533488.
4. Saving inserts the discount line linked to its class line, the same way Create Invoice does. The invoice total, GST after discount and balance update.
5. The usual edit approval rules (paid invoices / non-superadmin) still apply.

## Technical details
- `InvoiceDialog.tsx`: pass `earlyAvailable/siblingAvailable/onAddEarly/onAddSibling` to the edit-table `LineDiscountPopover`, using the line's `metadata.term_id` and the term's start date and total weeks.
- Add an edit item that uses the Discount product with `metadata.discount_kind` = 'early'|'sibling', `discount_for_item` = class line id, `discount_term_id`. The trigger skips rows that already have `discount_kind`, so nothing is split twice.
- `recalcItem`: discount-kind lines keep their negative total (no clamp to 0), and GST is reduced accordingly. Inserted with tax 0, matching the trigger's discount rows.
- Sibling eligibility comes from the existing sibling lookup (catalog `sibling_count` / `getSiblingDiscount`), and `siblingDiscountUsed` skips this invoice.
