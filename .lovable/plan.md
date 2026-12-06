# Hide "Mark seen" on /access Summary tab

On the /access Summary tab (Hp97533488 all-branch password), remove the "Mark seen" button from the Grading Fee Overrides and Discount Overrides lists.

- The lists still show every override, with clickable student names and invoice numbers.
- The Superadmin dashboard keeps its "Mark seen" buttons unchanged.
- Already-seen rows keep their faded look.

## Technical details
- `src/components/common/GradingOverridesList.tsx` and `DiscountOverridesList.tsx`: render the Mark seen button only when `mode === 'superadmin'`.
