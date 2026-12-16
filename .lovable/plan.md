# Select required variants before collecting an order

## Current behaviour

- On the /access Summary, **Collect** is disabled whenever a required size, colour or gender is missing. The screenshot’s “Select variants first” message explains the block but provides no way to resolve it there.
- The full Uniforms & Guards list already has variant controls and a staff-invoice variant window, but its collection checkbox is also disabled until every required variant is complete.
- The existing staff-invoice variant window handles invoice lines only. Package components, such as the Adidas Headgear in the screenshot, currently use separate inline selectors.
- Collection already has its own date/signature window and saves through `setGuardsCollected`.

## Changes

1. **Let Collect start the complete flow for verified orders.**
   - Keep **Collect** available when the order is verified but required variants are incomplete.
   - Continue blocking collection for unpaid, unverified, rejected or cancelled orders, with the existing explanation.
   - Apply the same behaviour to the Summary **Collect** button and the full Uniforms & Guards collection control.

2. **Open one shared variant window before collection when needed.**
   - Extend the existing variant window to support both staff-invoice lines and package/component products rather than adding another picker.
   - Show every relevant product/component with its quantity and the appropriate size, colour and gender fields.
   - Prefill choices already saved, including the chest guard size in the screenshot, and require every missing choice before saving.
   - Retain the existing Add/Edit variant actions and inline controls; this change adds the missing route from Collect without removing current functionality.

3. **Continue automatically to collection after variants save successfully.**
   - Save through the existing variant functions, refresh the order list, then open the existing collection date/signature window.
   - Do not mark the order collected or send its collection notification during the variant step.
   - Cancelling the variant window cancels the collection flow without collecting anything. Choices saved successfully remain saved if the later collection window is cancelled.
   - A failed variant save keeps the collection window closed and shows the error; no collection is attempted.

4. **Keep existing details and highlighting unchanged.**
   - Preserve invoice links, product/size/colour/gender/quantity display, verification rules, signatures, collection notifications and the amber/red uncollected-age warnings.
   - No database schema, pricing, payment or invoice-total changes are needed.

## Verification

- Reproduce the screenshot case with a verified Adidas package whose chest guard has a size but whose headgear still needs size and colour: **Collect → variant window → save → collection window**.
- Verify staff-invoice products with a missing size use the same sequence and save to the invoice line without changing amounts.
- Verify complete variants open collection directly; incomplete variants cannot be bypassed; unverified orders remain blocked.
- Verify cancelling or failing the variant step never calls the collection save, and cancelling collection leaves the order uncollected.
- Check that saved variants appear in both Summary and the full list, and that only the relevant order queries refresh.
- Run focused variant/display tests and desktop/mobile browser checks with simulated writes so no real order is collected.

## Technical notes

- Reuse `isVariantSelectionComplete`, `getComponentsForCart`, `invoiceVariantLines`, `setGuardsVariantSelections`, `setGuardsInvoiceVariant`, `GuardsCollectDialog` and the `guards-purchases` query.
- Make the collection-start decision explicit: verification block, variant selection, or collection. Add focused tests for that decision and the required-field rules.
