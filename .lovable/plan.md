# Limited edit button on invoice preview

## What staff get
- A new **Edit** button in the invoice preview dialog (next to Open / Print and Download), shown in `/access` wherever the preview opens (Students, School Fees, Uniforms & Guards, Grading, etc.).
- It opens a small "Edit details" dialog listing each invoice line. Staff can change only:
  - **Colour** and **Size** — Limited Edition, Uniforms & Guards and other products with variants
  - **Term** — class lines
  - **Slot** — class lines (weekday/time slot) and grading lines (grading slot)
- Product, quantity, price, discounts, GST and totals are read-only, so the invoice amount never changes.
- Works on paid and verified invoices without superadmin approval, because no money changes. Every change is logged in the invoice change history (who, what, old → new).

## Rules
- Changing a class line's term clears its slot (existing rule), staff then pick a slot in the new term. The price stays as invoiced; a different term price is not applied.
- Slot choices follow existing eligibility (branch, age, belt, public holidays, capacity).
- Grading slot change moves the linked grading registration; existing results/readiness are kept.
- Colour/size change updates the linked Uniforms & Guards / Limited Edition order and moves stock between variants.
- Staff must enter their branch password; branch passwords only edit invoices of their branches.

## Technical details
- `InvoiceDetailDialog.tsx`: add Edit button and new `InvoiceLimitedEditDialog.tsx`.
- New password-gated SECURITY DEFINER RPC `access_invoice_limited_edit(p_password, p_invoice_id, p_changes jsonb)`: whitelists metadata keys (size, color/design, term_id, slot ids, grading_slot_id), rejects any price/qty/product change, writes `invoice_change_logs`, syncs `guards_purchases`, entitlements/class slots and `grading_registrations`, adjusts stock via existing movement helpers.
- Reuse existing option loaders from `InvoiceDialog.tsx` (branch Limited Edition options, term list, slot picker).
