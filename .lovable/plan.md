# Copy Uniforms & Guards settings to other branches

## Goal
Add **Copy to other branch** to the Uniforms & Guards availability window on /access. Each time, choose **Availability**, **Prices**, or both, and select one or more destination branches.

## User flow
1. Place the button beside the selected branch, wrapping neatly on phones.
2. Copy from the selected branch’s saved settings. Disable copying while loading or saving, when there are no products, or while there are unsaved changes; explain “Save your changes before copying.”
3. Open a compact window showing the source branch, destination branch checkboxes and separate Availability and Prices checkboxes. Require at least one destination and one setting.
4. Exclude the source branch and restrict destinations to branches the user is authorised to manage. Allow selecting all eligible destinations.
5. Show a confirmation naming the destinations and chosen settings. Explain that these settings will replace the destinations’ current values for the source catalogue’s products and packages; fields not selected stay unchanged.
6. Copy in one operation, prevent repeated clicks, then report the number of branches updated. A failure leaves all destinations unchanged and keeps the window open for retry.

## Copy rules
- Availability copies both enabled and disabled values.
- Prices copies the saved price override, not the displayed default price. A blank override remains blank and uses the destination’s default.
- Do not copy age or belt limits: the existing window and service define these as product-wide settings, already shared across branches.
- Leave destination-only items, product definitions, stock, orders, existing invoices and completed payments untouched.
- Reject price copying between branches with different currencies; availability-only copying may proceed. Verify country/currency configuration during implementation rather than infer it from branch names.

## Technical details
- Reuse `GuardsProductSettingsDialog`, its existing branch list, service layer and settings styling.
- Inspect live branch-settings tables, current settings functions, grants and permission guards before adding the copy operation.
- Add a transactional server-side copy function using the existing branch-settings storage. Validate access to the source and every destination on the server; require superadmin sign-in or a staff password authorised for all selected branches.
- Read the source’s saved settings on the server. Preserve unselected destination fields, including when a destination has no saved override row. Record the actor using the existing settings audit pattern.
- Avoid one request per product or destination. No new table is planned unless inspection proves the existing storage cannot support the operation.
- Refresh affected availability settings and public product lists after success without starting unrelated staff-page reloads. Classify the new copy operation explicitly in the existing refresh handling if needed.

## Verification
- Tests for availability-only, prices-only and both; disabled items, blank overrides, destination-only items, repeated destinations, source exclusion and unchanged fields.
- Permission tests for superadmin, all-branch staff, restricted staff and unauthorised destinations; reject the entire copy if any destination is invalid.
- Verify currency checks and rollback on failure.
- Desktop and mobile checks: destination selection, confirmation, unsaved-change message, successful refresh and error retry.
- Use simulated writes or rollback-only database tests so real branch settings remain unchanged during verification.
