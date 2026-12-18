# Show before-and-after invoice adjustment details

## Goal
Make every Adjust request explain exactly what is proposed before the owner approves or rejects it, on desktop and mobile.

## Confirmed findings
- The approval screen already has a comparison display, but it is placed inside the mobile item-refund section rather than the adjustment section. Desktop adjustment rows do not show it.
- Adjustment requests can contain saved original items, an original total, proposed items and proposed totals.
- The two currently pending example requests contain those snapshots: INV-202612-0552 proposes S$397.85 → S$392.84; INV-202610-0189 proposes S$358.34 → S$316.10. Neither is applied yet.
- The current query returns one pending adjustment for each example invoice. Older-request labels must be based on the requests actually returned, not an assumption that an older request remains pending.

## Changes
1. Show one shared comparison for Adjust requests in both desktop rows and mobile cards. Keep student and invoice links, payment proofs, and existing approve/reject actions.
2. Show added, removed and changed items, including quantity or class weeks, unit price, line total, available discount details, variants, remarks and relevant term/coverage changes. Keep unchanged items collapsed to reduce clutter.
3. Show a compact financial comparison: subtotal, discount where reliably available, GST, invoice total, amount paid and balance due, plus the total increase or decrease. Use the invoice's currency and whole-cent calculations.
4. Clearly distinguish **Before request**, **Requested change** and **Current invoice**. Original snapshots remain historical; current paid amounts and balances are labelled as current. Calculate the projected balance from the requested total and current recorded invoice payment total, and identify any proposed conversion of overpayment to credit separately.
5. If an older request lacks original GST, discount, term or other fields, show “Not recorded” rather than inventing a historical value. Note-only requests show their requested change; incomplete structured requests show a clear details warning.
6. When several pending adjustments exist for one invoice, identify the latest request and label earlier ones “Older pending request”, with request date/time and a warning to compare them. Also flag when the current invoice no longer matches the saved before snapshot. Do not automatically reject, merge, hide or approve requests.

## Scope and safeguards
- Presentation and read-only loading only. Preserve existing approval writes, invoice calculations, payments, credits and financial history.
- No changes to /hello, unrelated approval types or database schema.
- Batch-load current invoice summaries/items for the relevant adjustment invoices through existing authorised reads; avoid one request per card.
- Missing comparison data must never appear as zero or as a confirmed unchanged value.

## Technical details
- Update `src/components/dashboard/InvoiceActionApprovals.tsx` and extract a typed comparison helper/shared display within the existing structure.
- Compare amounts in integer cents and items by saved IDs, including metadata only where both sides provide it.
- Reuse existing money/date formatting and approval-link conventions. Refresh comparison reads after existing approve/reject actions.

## Verification
- Add tests for changed weeks, changed price, added/removed items, linked discounts, unchanged items, missing snapshots, cent rounding, current-payment changes, and older/stale request labels.
- Check both example requests show the correct requested totals and changes without changing live records.
- Exercise desktop and mobile layouts, invoice/student links, missing-data states and multiple-request warnings with simulated records.
- Verify comparison loading refreshes after approval/rejection through simulated actions; do not approve real financial requests during testing.
- Run the relevant tests and review the latest build checks before completion.
