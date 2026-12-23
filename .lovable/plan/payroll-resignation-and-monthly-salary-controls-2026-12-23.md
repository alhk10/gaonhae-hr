# Payroll resignation and monthly salary controls

## Outcome
Add two buttons to each employee’s payroll review card:
- **Resigned** opens a dialog with **Resigned date**.
- **Update Monthly Salary** opens a dialog with **Salary** and **Salary start date** for full-time employees. Casual employees retain their existing work-based pay.

Keep the existing working-week and leave controls. Keep the layout compact on desktop and phone.

## Confirmed current behaviour
The payroll card already displays the employee’s joined and resigned dates, but its available controls are Salary & working week and Add leave. The current salary dialog saves a single-month override, not an ongoing dated salary change.

The employee record has `resign_date` and `base_salary`, and monthly overrides have `base_salary`. The inspected public schema has no salary-history table. Payroll currently uses resignation dates for employment-day proration and the resignation-month no-pay leave settlement; salary selection uses monthly overrides or the employee’s base salary.

## Agreed salary rule
- A start date on the first day of a month applies from that month.
- A start date later in the month leaves that month’s salary unchanged and applies from the next full month.
- Display the effective payroll month before saving, while retaining the entered start date.
- Example: 23/12/2026 starts the new monthly salary in January 2027; 01/01/2027 also applies in January 2027.
- This is an ongoing salary change, not a one-month override. Existing explicit monthly overrides remain visible and take precedence; show a notice when an override masks the new rate.

## Implementation order
1. Add the two dialogs to the card using the existing design and Shadcn date picker. Display dates as DD/MM/YYYY, with an interactive calendar inside dialogs. Prefill saved resignation dates and the applicable monthly salary; require valid dates and a positive salary.
2. Save resignation through a permission-checked action into the existing employee resignation field. Treat the date as the last employment day, matching current payroll use. Validate against the joining date and existing employment validation. Show a confirmation explaining final-month payroll and no-pay leave settlement; do not delete the employee or their records.
3. Store dated monthly salary changes with the employee, entered start date, effective month, amount and audit details. Retain the pre-change base as the historical baseline; future changes must not rewrite earlier months or replace the baseline prematurely. Reject ambiguous duplicate effective-month changes, with a clear error rather than silent replacement.
4. Resolve the applicable salary for each payroll month consistently in previews, server confirmation checks and original-month no-pay leave calculations. Preserve explicit month overrides and frozen payslips/exports. Include the dated changes in the payroll input fingerprint.
5. Refresh employee cards and figures after each save. Leave confirmed or paid payroll untouched. If a resignation or salary change would alter confirmed periods, block the ordinary save and explain that a payroll correction is required. Retain the final-pay warning and verify that later runs exclude resigned staff while final-month runs retain them.
6. Test both dialogs, validation, permissions, salary effective-month selection, override precedence, resignation proration, no-pay settlement and preservation of locked payroll. Check desktop and phone layouts and the clickable calendar.

## Technical details
- Use authenticated TanStack server functions calling guarded payroll operations; enforce authorization in the database as well as the screen. Inspect the existing payroll guard and employee-management permission rules before selecting the write permissions.
- Add only a salary-change history table and fields needed for effective-dated salary and audit history, with appropriate grants, row-level security and an employee/effective-month lookup index.
- Reuse `employees.resign_date`; no additional resignation column.
- Update the shared payroll calculation inputs, `preparePayroll`, database salary resolution and no-pay helpers together. Verify the current live function definitions before changing them.
- Preserve existing source allocations, confirmed snapshots, claims reimbursement and payment records.
- Keep the existing single-month salary override distinct from Update Monthly Salary, so working-week settings cannot silently become an ongoing salary change.

## Verification
- A salary starting 23/12/2026 leaves December unchanged and applies to January onward.
- A salary starting 01/01/2027 applies to January onward.
- Multiple salary changes select the latest applicable effective month without changing earlier months.
- Explicit monthly salary overrides take precedence in both preview and confirmation.
- Resignation limits paid employment days, triggers outstanding no-pay settlement in the resignation month and prevents ordinary future salary runs for that employee.
- Unauthorized callers cannot save either change; locked payroll remains unchanged.
- Saves refresh the card; invalid dates, amounts and conflicts produce readable errors.

## Scope
No salary, resignation date or historical payroll record changes merely by adding these controls. Changes happen only when an authorized user saves a dialog. No money is transferred and CPF is not submitted automatically.
