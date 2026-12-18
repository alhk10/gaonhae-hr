# Faster collection save, invoice number and per-item collection

## What I found

- Saving the collection itself is a single small update. The delay comes afterwards: on the /access Summary the Collect window stays open until the whole Uniforms & Guards order list has reloaded, and that reload took 1.7 to 5 seconds in three timed runs (163 orders, about 350 KB, including every saved signature image).
- The button gives no sign that it was pressed, so the wait looks like nothing happened.
- The window shows only the student's name: no invoice number and no items.
- Collection is recorded for the whole order only; there is nowhere to record that some items were handed over and others not.

## What will change

### 1. Save closes immediately
- On click, the button shows a saving state and both buttons lock, so a second click cannot save twice.
- As soon as the save succeeds, the window closes and the order's row updates on screen at once. The list then refreshes in the background.
- If the save fails, the window stays open with the error and nothing is marked collected.
- Same behaviour on the Summary card and the full Uniforms & Guards list.

### 2. Invoice number in the Collect window
- Under the student's name: invoice number (clickable, opens the invoice as elsewhere), branch and order total. Orders without an invoice show their order reference instead.

### 3. Item checkboxes with partial collection
- The window lists every item with its name, size, colour, gender and quantity, each with a checkbox. All uncollected items start ticked, so collecting a whole order is still one click.
- Staff untick anything not handed over. Only ticked items are recorded as collected, with the date, staff member and signature of that visit.
- Items collected on an earlier visit appear ticked and locked, with their collection date.
- At least one item must be ticked to save. The button reads "Save" / "Save without signature" as now.
- An order counts as collected only when every item is collected. Until then it stays in the uncollected list, showing "Collected 1 of 3" and which items are still waiting; the age colours (over 1 week, over 3 weeks) keep applying.
- The "collected" email to the parent is sent only when the last item is collected.
- Un-collecting an order from the full list (existing behaviour) clears all item records.
- Orders already marked collected are treated as fully collected; no existing record changes.

### 4. Lighter list reload
- The order list stops sending every signature image with each reload; a signature loads only when its order is shown as collected in the full list. This cuts the reload size by about a third.

## Checks
- Rule tests: all items ticked = collected; some ticked = partly collected and still listed; earlier collected items stay locked; nothing ticked cannot save.
- A rolled-back database trial for partial then final collection, and un-collect.
- Desktop and phone checks with simulated orders (no real records changed): timing from click to window close, failure case, invoice link, partial then full collection from both screens.

## Technical details
- Migration: add `guards_purchases.collected_items jsonb` (line key -> `{at, by, signature}`); extend `public_set_guards_collected` with `p_item_keys text[]` (null = all), setting `collected`/`collected_at` only when every line key is present; return whether the order is now complete. Line keys come from `guardsOrderDisplayLines`.
- `get_public_guards_purchase_list` returns `collected_items` (without signatures) and a `has_signature` flag instead of `collected_signature_url`; new small read for one order's signature.
- `GuardsCollectDialog`: invoice header via `InvoiceLink`, item checklist, saving state; `onSave(collectedAt, signature, keys)`.
- `SummaryTab`/`PublicGuardsPurchaseList`: optimistic `setQueryData` on `['guards-purchases']`, non-awaited invalidate; uncollected filter and "Collected x of y" from a new `src/utils/guardsCollectionItems.ts` helper with tests.
- `setGuardsCollected` sends the email only on completion.

## Not covered
- Why the database takes 0.4 to 0.8 seconds just to prepare even simple reads was not established; it affects every list, not only this one. I can look into it separately.
