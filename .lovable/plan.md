# Payroll card allowances

## Goal
Add an **Add allowance** button to employee payroll cards. Each addition lets you choose **This month only** or **Recurring monthly**.

## Confirmed current behaviour
- The new payroll cards show an allowance total but have no allowance-editing button.
- Older screens have allowance dialogs with predefined or custom names and amounts.
- Recurring employee allowances are stored in `allowances`; monthly allowances are stored in `payroll_monthly_overrides.allowances`.
- Payroll currently uses the monthly allowance list instead of the employee list when a monthly override exists. Simply saving a new item could therefore replace existing allowances rather than add to them.

## User flow
1. Click **Add allowance** on the selected employee’s draft payroll card.
2. Choose a predefined allowance or enter a custom name, then enter an amount.
3. Choose its scope explicitly:
   - **This month only:** applies to the selected payroll month and does not repeat.
   - **Recurring monthly:** starts in the selected payroll month and continues in subsequent months until changed or stopped.
4. Show existing allowance items, their scope, the proposed addition and the resulting monthly total before saving.
5. Save, refresh the employee card and update the confirmation list, gross salary, bank amount and applicable CPF calculations through the existing payroll calculation flow.

Use the selected month visibly in the dialog. Explain recurring changes before saving. Provide clear errors for missing names, invalid amounts, duplicate items, insufficient permission or confirmed payroll.

## Financial safeguards
- Add to existing items; do not replace unrelated allowances or discard monthly overrides.
- Keep the same allowance from being counted twice when recurring and monthly items coexist.
- Changes apply from the selected month, never silently to earlier months. Preserve confirmed payroll snapshots and historical no-pay calculations.
- Block changes for the selected employee/month once confirmed. Recurring changes must not alter any later confirmed records either.
- Keep once-only payroll source allocations intact so supplements do not pay allowances already included in the main run again.
- Record who changed an allowance, its scope, effective month and before/after amounts.
- Preserve existing CPF treatment; flag existing calculation holds rather than bypass them.

## Technical implementation
1. Introduce one allowance-resolution helper used by payroll previews, server confirmation checks and original-month no-pay calculations. Preserve existing monthly overrides as complete replacement lists; new month-only additions must explicitly retain the resolved existing items.
2. Add dated recurring allowance changes so later edits cannot rewrite prior months. Reuse existing allowance identities and employee records; add only the history fields required for effective-month resolution and auditing. Existing recurring rows remain the baseline before any dated change.
3. Add a guarded, authenticated allowance-save operation. Validate currency precision, positive amounts, scope, duplicate identities and payroll locks server-side. Save changes atomically and include them in the payroll input fingerprint to reject stale confirmations.
4. Add the compact dialog and button to `PayrollRunWorkspace`, reusing existing form controls and predefined allowance choices. Show itemised allowances on the card and carry them into frozen payslips and review exports.
5. Reconcile older employee/payroll allowance editing paths with the dated resolver so those paths cannot silently change historical calculations. Leave unrelated payroll controls unchanged.

## Verification
- Month-only addition raises the selected month’s allowance total but not the next month’s.
- Recurring addition applies from its selected month; earlier months remain unchanged.
- Existing recurring items and monthly overrides survive an addition without duplication.
- Changes or stopping a recurring allowance preserve earlier amounts and confirmed snapshots.
- Server and preview agree on allowance totals, gross salary, no-pay recovery, applicable CPF and bank amount.
- Confirmed payroll, unauthorized saves, stale confirmations and repeat submissions are refused safely.
- Main-run allowances are not paid again in a supplement.
- Exercise desktop and mobile dialogs, cancellation without saving, validation, saving and refreshed totals. Use temporary test records for financial workflow checks; explicitly report any real signed-in access that cannot be checked.
