# Allow editing Limited Edition color and size on existing invoices

## Problem
When adjusting an invoice (e.g. INV-202612-0207), Limited Edition T-shirt lines show Size/Color as plain text or "-" instead of dropdowns. The dropdown options come from the public `/hello` product list, which hides a product once its sale window has ended or its stock limit is reached, so older invoices get no options.

## Change
- Add a staff lookup that returns a Limited Edition product's designs and sizes by product, regardless of sale dates or stock (read-only, no prices or private data).
- In the invoice Adjust/Edit dialog, use that lookup for Limited Edition lines so Size and Color always show dropdowns (White/Black, 110–180).
- Lines with no size/color yet (rows 2 and 3 in the screenshot) can be filled in; saving updates the line description and its matching Uniforms & Guards entry as today.
- Create Invoice and `/hello` keep using the current public list, so ended/sold-out products still can't be newly sold.

## Technical details
- New SQL function `get_limited_edition_options(p_product_ids uuid[])` (SECURITY DEFINER, returns product_id, name, designs, sizes), granted to anon/authenticated.
- `InvoiceDialog.tsx`: in edit mode, merge results for the invoice's Limited Edition product ids into `leByProduct`.
- Verify by opening INV-202612-0207 in Adjust and setting size/color on all three lines.
