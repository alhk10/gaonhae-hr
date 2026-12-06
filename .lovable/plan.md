# Hide "Mark seen" on /access Summary tab

On the /access Summary tab (Hp97533488 all-branch password), remove the "Mark seen" button from the Grading Fee Overrides and Discount Overrides lists.

- The lists still show every override, with clickable student names and invoice numbers.
- The Superadmin dashboard keeps its "Mark seen" buttons unchanged.
- Already-seen rows keep their faded look.

## Technical details
- `src/components/common/GradingOverridesList.tsx` and `DiscountOverridesList.tsx`: render the Mark seen button only when `mode === 'superadmin'`.

# Hide closed trial requests on /access Summary tab

- Trial requests marked "closed" disappear from the Summary tab list; new, contacted and booked stay.
- Setting a request to closed removes it from the list right away. The Superadmin dashboard list is unchanged.
- `src/components/common/TrialRequestsList.tsx`: in `mode === 'access'`, filter out `status === 'closed'` rows.
