# Uncollected Order Age Highlighting

## Colour-coded ageing

- Use each uncollected order's existing `created_at` submission timestamp to calculate how long it has been waiting for collection.
- Keep the normal row style through the first seven days.
- When the order has been uncollected for more than one week, give the whole row an amber background and an “Over 1 week” label.
- When it has been uncollected for more than three weeks, use a red row background and an “Over 3 weeks” label instead of amber.
- Apply the thresholds strictly: exactly seven days is not highlighted; exactly 21 days remains amber; only elapsed time beyond those thresholds moves to the next level.
- Put the age label beside the existing order date so the warning remains understandable without relying on colour alone.
- Keep the invoice number, product details, amount, Open and Collect controls unchanged. Collected, rejected and cancelled orders remain excluded by the existing card filter.

## Technical details

- Add a small pure age-level helper that accepts the order timestamp and current time, returning normal, over-one-week or over-three-weeks.
- Handle a missing or invalid timestamp as normal rather than showing a misleading age warning.
- Use the helper in `SummaryTab.tsx` for the row classes and text label; no database schema or saved order data needs to change.

## Verification

- Add boundary tests for seven days, just over seven days, 21 days, just over 21 days, and invalid/missing timestamps.
- Check the Summary card on desktop and mobile with controlled order dates showing normal, amber and red rows together.
- Confirm existing product details and Collect behaviour still work and that no real order is collected during the check.
