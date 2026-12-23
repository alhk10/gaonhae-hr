# Fix: unable to add leave on the payroll card

## What I found

- The message in your screenshot, "Check employment dates, working week and leave reason", comes from the leave save itself. It is one combined message for four different problems, so it does not say which one applies.
- For ALBERT CORPUZ the cause is the working week: none is saved for him, neither as his standard week nor for November 2026. His joining date (01/05/2022), the dates 04/11/2026 to 07/11/2026 and the reason are all fine.
- This affects everyone: none of the 34 staff records has a working week saved yet, so Add leave currently fails for every employee until "Salary & working week" is saved first. The card's red line "Set and verify the working week for MOM calculations" is the same gap.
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

## After the fix

You will be able to repeat the entry in your screenshot for ALBERT CORPUZ: tick his working days in the same dialog and save. With a Monday to Friday week, 04/11/2026 to 07/11/2026 counts as 3 days; with Saturday included, 4 days.
