# Remove the grading delete icon

## Change
Remove the red trash/delete button from every grading row shown in the screenshot, including registration and payment-submission rows. This applies to desktop and mobile, including superadmin viewing the grading list.

Keep the edit pencil, refund-as-credit control, results, remarks, certificates and selection checkboxes unchanged. Do not remove delete controls from Competition, Seminars or Uniforms & Guards. Do not change existing records or deletion approval rules.

## Technical details
- Remove the grading-row `Delete row` button in `src/pages/public/PublicGradingList.tsx`.
- Remove an import only if it becomes unused. Leave shared deletion handling and the confirmation window intact where other tabs still use them.
- No database changes are needed.

## Verification
- Open the staff Grading tab and confirm the red delete icon is absent from all rows on desktop and mobile.
- Confirm edit and refund-as-credit controls remain available where they were before.
- Check compilation after the change.
