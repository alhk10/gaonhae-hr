# Fix: unable to add leave (payroll card and Add Bulk Leave)

Two separate screens fail for different reasons. Part A is the payroll card (first screenshot); Part B is Add Bulk Leave on the Leave Management page (second screenshot).

# Part A: payroll card

## What I found

- The message in your screenshot, "Check employment dates, working week and leave reason", comes from the leave save itself. It is one combined message for four different problems, so it does not say which one applies.
- For ALBERT CORPUZ the cause was the working week: none was saved for him when you tried. His 04/11/2026 to 07/11/2026 leave (4 days) has since been saved, so that entry is now in place. His joining date (01/05/2022), the dates 04/11/2026 to 07/11/2026 and the reason are all fine.
- This affects everyone: no staff record has a standard working week saved, so Add leave fails for each employee until "Salary & working week" is saved for the month of the leave. The card's red line "Set and verify the working week for MOM calculations" is the same gap.
- The leave would otherwise be accepted: he has 14 of 19 annual leave days used, there is no overlap with his existing leave, and no public holiday falls in those dates.
- Two further gaps found while checking:
  - Leave is counted with the working week of the month the leave starts in, so leave crossing into another month uses only the first month's week.
  - The Add leave button appears on casual staff cards, but leave records are only accepted for full-time staff (excluding Senior Partners), so it would always fail there.

## What will change

1. Add leave asks for the working week when it is missing
   - When no working week is saved for the month of the leave, the Add leave dialog shows the seven weekday tick boxes (same as Salary & working week) with a short note that it is needed to count leave days.
   - Saving stores that working week for the leave's month and, if the employee has no standard working week yet, as their standard week too, so you are asked once per employee rather than once per month.
   - When a working week already exists, the dialog shows it as a line of text ("Working week: Mon to Fri") with no extra step.
   - The dialog shows the number of working days that will be counted before you save.

2. Clear messages instead of one combined message
   - Separate messages for: no working week, leave before the joining date, leave after the resigned date, end date before start date, missing reason.
   - Existing messages for overlap, confirmed payroll, no working days in the range, and exceeding annual or medical leave entitlement stay as they are and are shown in full.

3. Leave that crosses a month end
   - Days are counted month by month using each month's own working week; if one of the months has no working week, the message names that month.

4. Casual staff cards
   - Add leave is hidden on casual and Senior Partner cards, since leave records apply to full-time staff only.

5. Nothing else changes
   - Confirmed or paid payroll stays protected, leave-approval permission is still required, and existing leave records are untouched.

## Technical details

- New migration replacing `payroll_internal.payroll_add_leave` (public SECURITY INVOKER wrapper kept, grants unchanged): optional `p_days integer[]` argument; when supplied and no working week exists for the leave month, write `payroll_monthly_overrides.working_days` for that month and `employees.payroll_working_days` when null, with a `security_audit_log` entry; split the combined RAISE into individual messages; count days per month with that month's override falling back to the employee standard week.
- `src/lib/payroll.functions.ts`: `addPayrollLeave` accepts optional `days` (0 to 6, unique) and passes it through.
- `src/components/payroll/PayrollRunWorkspace.tsx`: `LeaveDialog` receives the saved week for the chosen start month from the run bundle's overrides and the employee record, shows the weekday tick boxes only when missing, shows the counted-days preview, and hides the button for non-full-time or Senior Partner rows.
- Tests: extend `supabase/tests/payroll_calculations.sql` (missing week refused with the specific message, week supplied in the same call succeeds and is stored, cross-month counting, each validation message) and `PayrollRunWorkspace.test.tsx` (tick boxes appear only when missing, payload includes days, button hidden for casual).
- Verify: rollback SQL checks, unit tests, and a simulated browser run of the dialog at phone width. No leave will be added to real staff during checks.

# Part B: Add Bulk Leave (31/03/2026 to 03/04/2026, Annual Leave, 3 staff)

## What I found

- The screen shows only "Error adding bulk leave. Please try again." and hides the real reason. Nothing was saved for anyone: no leave exists for those dates.
- Bulk leave saves one employee at a time and stops at the first refusal, so one blocked employee stops everyone after them.
- Most likely cause (not confirmed, because the third ticked name is scrolled out of view): ALBERT CORPUZ has now used 19 of his 19 annual leave days, so 4 more days are refused. LIM SZE NIAN (1 of 18 used) and SEOKJUN KANG (1 of 14 used) have enough days. If the third person was not Albert, the fix below will show the true reason on the next attempt.
- Bulk leave counts calendar days, not working days. Your range was counted as 4 days although 31/03/2026 is Hari Raya Puasa, and rest days are counted too. The payroll card counts working days only, so the two screens disagree.
- Bulk leave does not check for overlapping leave, the joining date, or confirmed payroll, which the payroll card does.

## What will change

1. Bulk leave uses the same rules as the payroll card
   - Each employee's days are counted from their own working week, excluding public holidays; overlap, joining and resigned dates, entitlement and confirmed payroll are checked the same way.
   - The dialog shows the days per employee instead of one calendar-day figure.

2. Everyone is checked before anything is saved
   - If any ticked employee cannot take the leave, nothing is saved and the dialog lists each blocked employee with the reason, for example "ALBERT CORPUZ: 19 of 19 annual leave days used, 4 requested".
   - You can untick the blocked employees and save the rest, or change the leave type (for example Unpaid Leave for days beyond entitlement).

3. Missing working week
   - Employees without a working week for that month are listed with a prompt to set it; this uses the same tick boxes as Part A.

4. Entitlements are not changed. Leave beyond entitlement stays refused as Annual Leave.

## Technical details (Part B)

- New guarded function `leave_bulk_add(p_employees text[], p_type text, p_start date, p_end date, p_reason text, p_dry_run boolean)` that calls the same internal checks as `payroll_add_leave` for each employee inside one transaction and returns per-employee `{employee_id, days, error}`; any error rolls back all inserts. Requires leave-management admin or superadmin (same check as today's table policy).
- `BulkLeaveDialog.tsx`: call the function in dry-run mode when dates, type or selection change (debounced) to show per-employee days and blocks; submit calls it for real; replace the generic toast with the returned reasons; show display names.
- Tests: rollback SQL checks for all-or-nothing, entitlement block message, public holiday exclusion and overlap; component test for the blocked list and enabled/disabled submit.

## After the fix

On the payroll card, Add leave will ask for the working week in the same dialog when it is missing. In Add Bulk Leave, you will see exactly who is blocked and why before saving, and the remaining staff can be saved in one go.
