# Hide cancelled and refunded competition rows

## Scope
Apply this to the `/access` Competitions tab shown in your screenshot. Keep financial records and other tabs unchanged.

## Changes
1. Hide cancelled, refunded and Cancelled & Refunded entries from the default list. Check both the competition entry status and its linked invoice status so cancelled invoices cannot appear as active entries.
2. Keep an explicit Cancelled / Refunded filter for viewing historical records when needed. Pending, Paid & Verified and Rejected filters retain their existing purpose.
3. Use the same filtered entries for the screen, Print and Print Report. Currently both print actions filter events, branches and registration but do not apply the payment-status filter.
4. Preserve invoices, payments, refunds, student links and all existing actions on entries that remain visible. No financial recalculation or deletion.

## Technical details
- Update the competition filtering in `src/pages/public/PublicGradingList.tsx`.
- Share the status-selection logic between the displayed list and both print actions, covering cancelled/refunded status variants.
- No database changes are required.

## Verification
- Add tests confirming cancelled and refunded entries are hidden by default, explicitly accessible through their filter, and excluded from the default printed lists.
- Confirm active, pending, paid and rejected entries remain available through the appropriate filters.
- Check desktop and mobile with representative records, including an entry whose linked invoice is cancelled while its entry status is still pending.
- Check the latest build results before completion.
