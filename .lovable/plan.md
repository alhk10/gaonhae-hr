# Let Edit invoice change descriptions and amounts for everyone

## What's wrong today
Edit (from the invoice preview in /access and School Fees) always opens in the locked mode. That mode only allows colour, size, slot and term, so descriptions, quantities, prices, discounts and lines are greyed out.

## What will change
- Edit opens the full editor for everyone. Staff can change descriptions, quantities, prices and discounts, and add or remove lines. Totals update live.
- **Superadmin:** Save applies straight away, as it does now.
- **Hp97533488 (all-branch password):** Save applies straight away, the same as superadmin, and the change is logged in the invoice history.
- **Branch passwords:** Save sends the changes for approval. The request shows on both approval pages with the old → new lines and totals, and the invoice stays unchanged until superadmin or Hp97533488 approves it.
- If the only changes are colour, size, slot or term, they still save straight away for everyone, as they do today.
- When an invoice already has an edit waiting for approval, a second edit is blocked with a clear message.

## Technical details
- `InvoiceDetailDialog.tsx` and `SchoolFeesTab.tsx` open `InvoiceDialog` without `detailsOnly`.
- `InvoiceDialog` save path for password sessions:
  - When `invoiceDetailChanges` covers everything (no money, line or description changes), use `access_invoice_limited_edit`.
  - Otherwise call the existing `access_submit_invoice_adjustment`. With the all-branch scope, immediately call `access_invoice_edit_decide(p_approve=true)` on the returned request id, so the existing server path applies it.
- Check that `access_invoice_edit_decide` applies `description` and `line_discount` metadata on updated lines. Extend it to do so if it doesn't.
- Verify on INV-202611-0073: fields are editable, and a branch-password save creates a pending request. Then roll back.
