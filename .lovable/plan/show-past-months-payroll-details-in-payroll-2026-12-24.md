# Show past months' payroll details in Payroll

## What I found

**The past records are still saved.** 180 paid employee records from November 2025 to November 2026 are in the system. Payroll does not show them.

| Month | Staff paid | Bank total | CPF marked paid |
|---|---|---|---|
| November 2025 | 2 | S$7,540.00 | 0 |
| December 2025 | 14 | S$55,722.35 | 0 |
| January 2026 | 15 | S$50,493.03 | 0 |
| February 2026 | 15 | S$31,877.29 | 0 |
| March 2026 | 15 | S$54,262.35 | 0 |
| April 2026 | 14 | S$53,671.42 | 0 |
| May 2026 | 15 | S$54,593.98 | 0 |
| June 2026 | 17 | S$55,633.30 | 0 |
| July 2026 | 18 | S$57,813.41 | 12 |
| August 2026 | 17 | S$55,651.10 | 11 |
| September 2026 | 17 | S$56,729.12 | 11 |
| October 2026 | 11 | S$30,499.69 | 0 |
| November 2026 | 10 | S$13,486.79 | 0 |

**Why they look missing**

- **Open payroll** on a past month starts a new, empty payroll with freshly calculated cards. It ignores what was already paid. This happened when November 2026 was opened on 25/12/2026 at 00:07.
- The only trace of the real records is a folded list at the bottom of the page, showing employee codes and no amounts.

**Two problems this causes**

- Nothing stops an already-paid employee from being confirmed again in that new payroll. If that happened, a S$0 payslip could replace the real one in the payslip list.
- An empty payroll left open for a past month blocks a supplement for the same month.

**Some records were never saved.** These staff were employed in the month but have no paid record. I cannot tell from here whether they were paid.

| Month | No paid record |
|---|---|
| November 2026 | LOUIS KANG, LEE SOOHYUK, KANG HYEONMAN, ALVIN LEE, ISAAC WONG, HENG WAI ALAN LEE, JOIE LING CI KONG |
| October 2026 | CHA JINWOO, KANG HYEONMAN, ALVIN LEE, ISAAC WONG, HENG WAI ALAN LEE, JOIE LING CI KONG |
| June 2026 | HENG WAI ALAN LEE, JOIE LING CI KONG |
| February 2026 | KANG HYEONMAN, ALVIN LEE |
| November 2025 | 14 staff; only ALBERT CORPUZ and CHA JINWOO were saved |

Nothing before November 2025 is saved.

## What will change

### 1. A year overview on Payroll

Before a month is opened, Payroll lists every month of the chosen year: status, staff paid, gross, claims, CPF and bank total. Select a month to see its details. December 2026 appears in the same list with its current status.

### 2. Saved details for each past month

Choosing a past month shows what was saved, straight away, without creating a new payroll.

- **Totals:** staff, gross, claims, employee and employer CPF, and bank total.
- **Staff list:** full-time first, then casual, with gross, allowances, claims, deductions, CPF, bank amount, salary paid date and CPF paid status.
- **Employee details:** basic salary, each allowance and deduction, claims total, no-pay leave and encashment where saved, who recorded the payment and when. Casual staff also show each work date, branch, clock times, hours and pay.
- **Leave dates:** taken from Leave Management and labelled that way, because the older payroll did not save them.
- **Downloads:** the payslip for each employee, and a list of the month for your records.

Figures appear exactly as saved and are never recalculated.

- Details the older payroll did not keep, such as a payment reference, say **Not recorded** instead of S$0.
- Nine July to September 2026 records have no figures of their own. They show the matching working copy, labelled "from saved working record".
- Three February 2026 records list S$138.74 of claims that were not part of that month's bank amount. Those claims are already marked as paid in August 2026. The February details will say the claims were not included in the payment.

### 3. Staff without a saved payment

Each past month shows a **No payment recorded** list with the staff named above. A **Process these staff** button opens the normal payroll cards for only those people.

- If they were already paid, confirm the card and record the actual payment date and reference.
- If they were not paid, pay them and record it the same way.
- Check the salary on each card first, because it uses the salary saved for that month or the current one.

### 4. Protection for months already paid

- An employee with a saved payment for that month cannot be confirmed again in main payroll. Corrections still use a supplement.
- A saved payslip can no longer be replaced by an empty one.
- An empty payroll left open for a past month no longer blocks a supplement.

Past records stay read-only. I will not change, delete, pay or confirm any real payroll, including the empty November 2026 one.

## Checks before I finish

- Compare staff counts and bank totals on screen with the table above for all 13 months.
- Check one full-time and one casual employee from each saved format, including the nine records without figures.
- On temporary records, then undone: confirm that an already-paid employee is refused, a missing employee can be processed and paid once, and a supplement works with an empty payroll open.
- Confirm that December 2026 and the unlock steps behave as before.
- Confirm that people without payroll access cannot read past months.
- Check the page at desktop and phone size with sample data. I cannot sign in as you, so your first look at a past month will be the first real check.

## Technical details

- **Database**
  - Add read-only `payroll_saved_year(p_year)` for monthly totals and `payroll_saved_month(p_period)` for records, approved leave overlapping the month, and employed staff without a paid record.
  - Both are guarded by `_payroll_guard`, use `month_key` for the "November 2026", "11" and "2026-11" formats, and grant execute to `authenticated` only on the wrapper and internal function.
  - `payroll_confirm_run` refuses a main-run row when the employee has a record with `run_id IS NULL AND salary_paid` for that month.
  - The supplement check ignores a main draft that has no locked records or reviews and no `editing_employee_ids`, when the month already has saved paid records without a run.
- **No paid record rule:** monthly-paid staff employed in the month with a salary, or casual staff with completed attendance on an approved booking. SULIS SETIOWATI has no monthly salary, so she is not listed.
- **Calculation:** `preparePayroll` leaves out employees with a saved non-run payment when `run.kind` is `main`. Supplements are unchanged.
- **Page:** `/payroll` without a `run` shows the year overview or the saved month. Selecting a month never calls `payroll_open_run`; that runs only for a month without saved payments, **Process these staff**, or a supplement. New `PayrollYearOverview.tsx` and `PayrollSavedMonth.tsx` replace the folded "Historical payroll records" list.
- **Payslips:** `normalisePayslips` keeps the paid historical record ahead of a main-run record for the same month. The same normaliser supplies the working-copy fallback to the new screens.
- **Tests:** add unit tests for month totals, fallback labels, missing staff and paid-record precedence, a rollback SQL suite for access and re-confirmation, and rerun the existing payroll suites.
