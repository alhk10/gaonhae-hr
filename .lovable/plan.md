# Uniforms & Guards: proof, invoice variants and collection sign-off

## What's wrong
- Orders that come from staff invoices have no proof attached to the order itself, so Proof shows "—". The proof is saved on the invoice's payment instead.
- Variants and the Collected tick only understand /hello orders, so invoice orders show "—" and are blocked with "Select variants first", even when the invoice already has a size, like EDGAR's or ANYA's.

## Changes
1. **Proof**: when an order comes from an invoice, show the payment proof thumbnail from that invoice. It opens in the same viewer.
2. **Variants from the invoice**: show each line's size and colour/design as saved on the invoice, e.g. "Adidas Dan Uniform · 160".
3. **Missing variant**: when an invoice line has no size, Variants shows an "Add variant" button. It opens a small dialog with size and colour pickers for each line. Saving updates the invoice line, so the invoice PDF and this list show the same value, and the amounts stay the same.
4. **Collect dialog**: ticking Collected opens a dialog with a signature pad and the date collected, which defaults to today and can be changed. Staff can save without a signature. The saved date and a small signature thumbnail show in the Collected column. Unticking asks for confirmation and clears the collection.
5. Collected stays blocked until the order is verified and every line has its variant.

## Technical details
- New columns on `guards_purchases`: `collected_signature_url`, plus `collected_at`, which the dialog now sets. Extend `public_set_guards_collected` with optional `p_collected_at` and `p_signature_url`. The signature PNG goes to private storage, reusing the signature/proof upload path.
- Include the invoice's latest non-rejected payment proof (`proof_of_payment_url`) in the list query when the order has no proof of its own.
- Treat `inv:` item keys as invoice-backed. They are complete when `size` is set, or when the product has no sizes. The dialog saves through `access_invoice_limited_edit`, which re-syncs the order.
- Check in the browser: EDGAR (INV-202611-0038) shows proof and variant, Collect opens the dialog, and saving without a signature works.
