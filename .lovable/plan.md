# Show staff-invoiced uniforms & guards in Uniforms & Guards, and print sizes on invoices

## What's wrong
- INV-202611-0027 (EYAN CHUA, Yishun) has an Adidas Poom Uniform, size 140, paid and verified. But it has no Uniforms & Guards order behind it, so the tab doesn't show it. Right now only Limited Edition lines on staff invoices create orders.
- Since April, about 75 uniform lines and 149 guards/accessories lines on staff-made invoices have no matching order either.
- The invoice PDF never prints the size or colour that was saved on the line.

## Changes
1. When staff create or edit an invoice, every Uniforms & Apparels and Protection Guards & Accessories line gets its own Uniforms & Guards order. The order copies the item, size/colour, quantity, branch, student and payment status, the same way Limited Edition lines work now.
2. A line that already has an order is never duplicated. Editing an invoice updates its order, and deleting or refunding the invoice cancels it, using the deletion flow that already exists.
3. One-time backfill: create the missing orders for current invoices from 1 April 2026 that aren't cancelled. Stock is not moved again for these old invoices.
4. Invoice PDF and preview: print the variant under the product name, e.g. "Adidas Poom Uniform — Size 140" or "Design: White · Size 130".

## Technical details
- Extend the existing invoice-item → guards_purchases sync trigger/function (used for `le:` lines) to cover the two categories, keyed by invoice_item id so it can run again safely.
- Status maps from the invoice: paid/verified → verified, other → pending.
- `invoicePDFGenerator.ts` and the invoice detail line list render `size_variant` (and metadata design).
- Check: INV-202611-0027 shows in Yishun Uniforms & Guards, and its PDF prints "Size 140".
