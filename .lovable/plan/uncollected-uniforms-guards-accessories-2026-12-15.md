# Uncollected Uniforms, Guards & Accessories

## Summary card

- Rename “Uncollected guards” to “Uncollected Uniforms, Guards & Accessories” and update the empty message to use the same wording.
- Show the linked invoice number on every order that has one, using the existing invoice number returned with the purchase; show a dash only when no invoice is linked.
- Keep the existing date, student, branch, amount, count, total and Open action.
- Replace the generic “Item” text with one readable line per ordered product showing:
  - Product name.
  - Size, when required or selected.
  - Colour, when required or selected; limited-edition `design` values are shown as colour.
  - Quantity, including quantities greater than one.
- Include uniforms, guards, accessories, staff-invoice orders and limited-edition products. For packaged guards, show the selected size/colour for each component rather than losing those details at package level.
- Mark missing required variants clearly instead of displaying them as if they were selected.

## Collect action

- Add a Collect button beside Open on each uncollected order.
- Reuse the existing collection window with collection date and optional signature.
- Apply the same eligibility rules as the full Uniforms & Guards list: the order must be verified and all required variants must be selected.
- When collection is not yet allowed, disable Collect and show whether verification or variant selection is still needed; Open remains available so staff can complete those steps.
- Save through the existing collection function so the collection date, staff identity, signature and existing notification behaviour remain consistent.
- On success, close the window and refresh the shared orders query so the order leaves the uncollected card and its count and total update. On failure, keep the order uncollected and show the error.

## Technical details

- Add a small shared formatter for guards order display lines, using the stored `label`/`name` fields and the existing component and variant helpers in `guardsPurchaseService`.
- Update `SummaryTab.tsx` to retain the original order row for collection, render the formatted lines, and host `GuardsCollectDialog`.
- Reuse `setGuardsCollected`, `getComponentsForCart` and `isVariantSelectionComplete`; do not create a second collection rule or database path.
- Add focused tests for limited-edition colour/size/quantity, staff-invoice products, package components and missing variants.
- No database schema changes and no existing collection records are changed as part of implementation.

## Verification

- Run the formatter tests and the project checks.
- In the running app, check the Summary card with real uncollected limited-edition, uniform, guard and accessory orders: invoice numbers, product names, sizes, colours and quantities must be visible instead of “Item”.
- Check desktop and mobile layouts, including multiple products and long product names.
- Open Collect from the summary and verify the date/signature window; confirm ineligible orders explain what is missing.
- Exercise a successful collection without altering an existing real order by using a controlled test/stubbed response, then confirm the row, badge count and total refresh correctly.
