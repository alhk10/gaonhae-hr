# Fix: colour can't be chosen for the Limited Edition Christmas T-shirt on a new invoice

## Cause (confirmed)
- The Christmas T-shirt sale ended on 04/12/2026. When creating a new invoice, the form only loads design/size choices for Limited Edition items still on sale, so after 04/12 it treats the T-shirt like a plain product.
- Because of that, the White/Black choice never appears, the "please choose a design" check is skipped, and the size shows as plain text (150) with colour "-".
- Lines already added to a new invoice also show size and colour as plain text with no way to change them.

## Changes
1. Create Invoice: load design and size choices for any Limited Edition item picked or already on the list, even after its sale has ended (same lookup the Edit invoice view already uses).
2. When adding the T-shirt, the Design and Size pickers appear and both stay required.
3. Lines already in the Create Invoice list get Size and Colour dropdowns for Limited Edition items, so staff can fix them before saving; the line name updates to e.g. "(White / 150)". Price and totals don't change.
4. Saved invoice lines carry the colour and size through to Uniforms & Guards as today.

## Check
- Create an invoice in the preview with the Christmas T-shirt: pick White / 150, change it to Black on the list, confirm the line reads "(Black / 150)" and the total is unchanged, then discard without saving.

## Technical details
- `src/components/sales/InvoiceDialog.tsx`: in the LE options effect, call `get_limited_edition_options` for `newItem.product_id` plus `items` product ids in create mode too (not only `!isCreateMode`).
- Create-mode rows (~line 2290): render Select for size/colour when `leByProduct[item.product_id]` exists, reusing the description/metadata update logic from `handleEditItemFieldChange`.
- No database changes.
