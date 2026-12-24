# Payroll continuity, allowances and casual attendance

## Goal
Carry working days and allowances into new payroll months, provide complete add/edit/remove controls, and let payroll administrators correct casual work and attendance from each employee card. Correct Singapore’s 2026 holidays to MOM’s published dates, with leave changes applied only after an explicit before-and-after approval.

## Confirmed current behaviour
- Current-month payroll falls back to the employee’s standard working week, but original-month no-pay calculations require an exact monthly override. This produces avoidable warnings even when a standard week is saved.
- The allowance resolver includes month-only items only in their entered month. Previous-month one-offs therefore do not appear automatically in a new month.
- The payroll allowance dialog supports additions, edits and stops, but its scope choices no longer match the new rule that every previous-month item carries forward until removed.
- Casual cards display calculated work rows but have no attendance-editing button. Older dialogs can edit attendance times or create bookings separately; they do not provide one guarded payroll workflow for viewing, adding and removing complete work entries.
- Invalid clock-out times are not rejected clearly. RYAN GOH’s 18/12/2026 entry has clock-out 14:16 before clock-in 14:18 and currently produces zero paid hours.
- The saved 2026 Singapore holiday calendar contains several 2025 dates shifted into 2026. MOM publishes Chinese New Year on 17–18 February, Hari Raya Puasa on 21 March and Good Friday on 3 April, among other corrections, with observed holidays on 1 June, 10 August and 9 November. [MOM’s official 2026 calendar](https://www.mom.gov.sg/newsroom/press-releases/2025/0616-public-holidays-for-2026) is the source for the correction.
- Four approved leave records overlap incorrect or missing holiday dates. Three 31/03/2026–03/04/2026 records retain three counted days but their dates move between March and April. ALBERT CORPUZ’s 02/05/2026–14/05/2026 annual leave recounts from 13 saved days to 11 working days.

## 1. Working days carry forward
1. Resolve each employee/month from the latest applicable saved working week, falling back to the employee’s standard week when no dated change exists.
2. Use that same resolution on payroll cards, original-month no-pay recovery, leave entry, bulk leave and final confirmation.
3. Saving a changed week applies from the selected month to later draft months until another change exists. Earlier months remain unchanged.
4. Show the effective week and its source on the card and in leave dialogs, for example “Carried from December” or “Standard working week”.
5. Refuse changes that would rewrite confirmed or paid payroll; direct those cases to a payroll correction.

## 2. Previous-month allowances by default
1. When a draft payroll month opens, start with every resolved allowance from the immediately preceding month, including previous one-offs.
2. Every listed item continues into later draft months until explicitly removed. This supersedes the earlier assumption that a month-only item disappears automatically.
3. Show each item’s amount and origin, such as “Carried from November”, “Added this month” or “Recurring employee allowance”.
4. Replace the misleading future-scope choice with a simple current-list editor:
   - **Add allowance:** predefined or custom name and amount.
   - **Edit:** change the amount from the selected month onward.
   - **Remove:** exclude it from the selected month onward after confirmation; earlier payroll remains unchanged.
5. Display the before-and-after allowance total, gross salary, applicable CPF and bank amount before saving. Refresh the confirmation list and exports after saving.
6. Preserve historical scope values for auditing, but do not present scopes as different future behaviour under the new carry-forward rule.
7. Keep once-only source allocations so a supplement cannot repay an allowance already paid in the main run.

## 3. Casual slot attendance dialog
Add **View & edit attendance** to each casual employee’s payroll card. Full-time cards remain unchanged.

The dialog covers the selected payroll month and lists the union of approved bookings and attendance records, including unmatched entries. Each row shows:
- Date and branch.
- Booking status and whether an approved booking exists.
- Attendance status, clock-in and clock-out.
- Counted hours, expected slot hours, rate and calculated pay.
- A plain exclusion reason for missing attendance, missing times, duplicates, invalid time order, outside-employment dates, cutoff carryover or prior allocation.

Actions:
1. **Edit times:** enter clock-in and clock-out, require clock-out after clock-in, and preview the recalculated pay before saving.
2. **Add work date & time:** choose date, branch, clock-in and clock-out. Save an approved work booking and matching attendance atomically; reuse an existing unmatched booking or attendance record instead of creating a duplicate.
3. **Remove:** ask for confirmation and exclude the work entry from draft pay. Cancel the booking and remove or invalidate its linked attendance consistently, retaining an audit record of the removed values.
4. Dates after the main-run cutoff remain assigned to their actual work month and appear as supplement/carryover entries rather than being silently added to early pay.
5. Once payroll is confirmed, paid or the slot is allocated, the row becomes read-only. Changes require a payroll correction; completed financial records are never deleted.

Do not change the existing employee self-booking flow or the established rate, qualification, proration and milestone rules. Extra times that fall outside the configured payable slot must show their exact pay effect instead of silently becoming zero.

## 4. Holiday correction and approved leave recount
1. Build a preview from MOM’s official 2026 dates before changing data. List holidays to add, remove or rename, including observed Monday holidays.
2. Recalculate every affected 2026 leave record using the shared working-week resolver and corrected holiday set.
3. Show each affected employee, leave type and date range with old/new counted dates and totals. Include annual-leave balances, annual/no-pay splits, original-month no-pay recovery and payroll effects.
4. Explicitly highlight that the three 31/03–03/04 records keep three days but move counted dates across months, and that Albert’s May record changes from 13 to 11 days.
5. Require the owner to review the complete preview and approve once. Apply holiday corrections and approved leave recounts atomically with an audit record and a preview fingerprint to reject stale approvals.
6. Leave unrelated leave records, rejected requests and confirmed payroll snapshots untouched. If a recount affects locked payroll, report the required correction rather than modifying it.
7. Because the shared holiday calendar also affects class booking and scheduling, verify those screens against the corrected dates without automatically altering existing bookings.

## Financial and access safeguards
- Use the existing authenticated payroll-administrator guard for every new read and write; anonymous access remains revoked.
- Lock affected employee/run rows during saves, validate all values server-side and record actor, action, month and before/after details.
- Include working weeks, resolved allowances, bookings, attendance and approved recounts in the payroll fingerprint so stale confirmations fail safely.
- Never rewrite confirmed payslips, source allocations, salary payments or CPF records. Corrections use supplements or explicit adjustment records.
- Keep calculations in whole cents and preserve the existing CPF holds and once-only payment rules.

## Technical implementation
1. Add a shared SQL working-week resolver and expose its resolved employee/month values in the payroll bundle. Use them in payroll preparation, no-pay recovery and leave operations; remove the exact-month-only fallback assumptions.
2. Update allowance resolution to carry the preceding month’s complete list forward with dated additions, edits and removals. Adapt `payroll_save_allowance` and its server function for the simpler actions while retaining historical records and allocation guards.
3. Add guarded casual-work preview/save operations for upserting booking-plus-attendance entries and removing draft entries. Validate employment dates, duplicates, time order, cutoff, payroll locks and allocations; write audit details. Call them through validated TanStack server functions and refresh the run afterward.
4. Add read-only holiday/leave recount preview and guarded approval/apply operations. Use a fingerprint and transaction so holidays and leave counts cannot disagree partway through the update.
5. Update `PayrollRunWorkspace`, `PayrollAllowanceDialog` and shared payroll types. Add a focused casual attendance dialog rather than duplicating the older payroll screens.
6. Keep the existing route and confirmation/payment/CPF process. No new booking time columns are needed: booking supplies date/branch and attendance supplies actual clock-in/out.

## Verification
- Unit-test working-week carry-forward, historical overrides, allowance carry-forward including one-offs, edit/remove behaviour, duplicate prevention and once-only supplement allocations.
- Test casual add/edit/remove, unmatched rows, invalid time order, missing times, duplicate attendance, outside-employment dates, post-cutoff work and locked/paid refusal.
- Add rollback-only SQL checks for permissions, atomic writes, audit records, fingerprints and confirmed-payroll protection.
- Verify MOM holiday diffs and all four affected leave records before approval; confirm no leave changes occur on preview or cancellation and exact approved changes occur afterward.
- Confirm server and browser totals agree for allowances, leave recovery, casual pay, CPF, bank amounts, confirmation snapshots, exports and payslips.
- Exercise desktop and phone layouts, loading, empty, error and cancellation states. Use temporary records for destructive checks and report any real signed-in workflow that cannot be exercised.
