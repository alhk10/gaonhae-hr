# Let Edit invoice change line details and amounts

## What's wrong today
On external invoices such as INV-202611-0073, every line uses the same placeholder "Custom item" product. The Edit screen shows only that placeholder name, so staff can't see or change the real description (for example "30 Mins Lesson (External) 9 to 12 pax… (less 5%)"). The line discounts (5% and 100%) are saved only in the totals, not as a discount the Edit screen knows about. Changing a quantity or price would silently drop the discount.

## What will change
- Each line in Edit gets an editable **Description** field under the product picker. Custom lines show their description instead of "Custom item". Product lines still default to the product name but can be renamed.
- Edit can **switch a line to Custom** and back, the same way as the New external invoice form. A custom line takes any description and price.
- When Edit opens, each line's existing discount is worked out from its saved total and shown in the Disc column (for example 5% or 100%). Totals stay exactly the same until staff change something.
- Qty, Price, Disc and Description changes update the line total, Subtotal, GST, Total and Balance due straight away, and Save writes them.
- The current approval rules stay: superadmin saves directly, other staff send changes on paid invoices for approval, and the "Why this change?" remark is kept.

## Technical details
- `InvoiceDialog.tsx` edit table: add a description `Input` (bound to `item.description`, also sets `product_name` for custom lines). Detect custom lines when the product is not in `viewProducts`, or is the external placeholder product. Add a Custom/Product toggle.
- On load (`setEditItems`), infer `discount_type: 'percentage'` and `discount_value` from `total_amount` against `quantity × unit_price` under the invoice's tax mode, rounded to 2 dp. Fall back to a fixed amount when the percentage isn't a clean number. Mark the line so `recalcItem` reproduces the stored total.
- Save path (update/insert on `invoice_items`) already writes `description`. Also persist `metadata.discount_type/discount_value` so later edits keep the discount.
- Approval submission (`originalItems`) already includes description, so the diff card shows renamed lines.
- Check: open INV-202611-0073 in Edit, confirm the lines show S$1,665.08 / S$3,541.41 / S$283.40 / S$0.00 unchanged, then change a quantity and description and confirm the totals update.
