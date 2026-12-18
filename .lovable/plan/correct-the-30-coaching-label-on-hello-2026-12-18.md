# Correct the $30 coaching label on /hello

## Requested change
Show **Kyukpa Coaching Fee — $30.00** for the choice in the screenshot, instead of **Standard Coaching Fee — $30.00**. Keep **Standard Coaching Fee — $120.00** unchanged.

This is a label correction only: do not change configured prices, GST, totals, invoice lines, existing registrations or payments.

## Implementation
1. Inspect the affected event's category names and coaching-rate associations. The current label helper recognizes Kyukpa only when every category at that rate exactly matches “Kyukpa”; confirm which configured name or association causes the screenshot's label.
2. Correct the display-name mapping for Kyukpa-associated coaching, using the category association rather than hardcoding $30 as a universal price. Preserve the standard coaching label for standard categories.
3. Keep coaching below events and preserve disabled automatic selection: Kyukpa alone selects its configured fee; combined events select only the highest configured fee.

## Verification
- Cover the affected category name and $30 configuration in the existing helper tests, alongside standard and combined selections.
- Check /hello on desktop and mobile: $30 reads Kyukpa Coaching Fee, $120 reads Standard Coaching Fee, selections remain locked, and totals are unchanged.
- Check the latest build result before completion.
