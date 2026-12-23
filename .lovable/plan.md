# Payroll, leave and claims overhaul

## Outcome

One controlled process: review full-time employees card by card, then casual employees; confirm a consolidated list; pay salary; submit CPF; close the run. Each screen, payslip and export uses the same saved calculation. Preserve paid history and record corrections separately.

## Confirmed business decisions

- Salary payment: second day of the following month; December salary on 24 December.
- December casual pay on 24 December covers work through 23 December. Work on 24–31 December goes into January payroll, with original work dates retained.
- Claims: approved claims submitted within the payroll month only; later submissions wait for their own submission month. Do not select by receipt date.
- Settle unpaid leave deductions in December or the resignation month, not monthly.
- Use December salary at a fixed rate for year-end valuation. The previously proposed interpretation was monthly salary × 12 ÷ 365 per day; this requires the safeguard below.
- Enter missing leave dates directly on each payroll card, saving genuine leave records visible in Leave Management.

## Verified starting point

The code and live data checked for this plan show:

- There are two 2026 leave requests, for one employee, totalling 14 days. Missing records cannot be treated as zero leave without confirmation.
- There are no December 2026 payroll records yet, and one December-employed full-time employee has no positive base salary.
- Of 106 claims submitted during 2026, 73 have a payroll-month marker. A missing marker does not prove non-payment; reconcile it against saved payroll before including it again.
- Current unpaid-leave deduction and join/resignation pro-ration use calendar days. Excess annual leave is included in the monthly deduction.
- The CPF helper caps wages at S$6,800, uses older age rates, rounds to cents and does not correctly apply all PR categories. There are additional calculation paths in payroll review, casual payroll and payment processing.
- The casual calculation service includes approved claims in gross pay passed to CPF. Genuine expense reimbursements must be separated from wages.
- The optimized claims read filters submission dates but does not exclude an existing payroll payment marker, and its month boundaries are not explicitly Singapore-time boundaries.
- Saving an employee payroll record writes an unlocked flag; finalization updates only the period-summary record. Replace this with enforced per-run/per-record locking.
- Existing access policies distinguish payroll, claims and leave administrators. Payroll-card entry must not grant general leave or claims management to every payroll user.

## Safeguards before money is confirmed

1. **Fixed unpaid-leave rate:** MOM states that authorised no-pay leave for monthly-rated employees is an incomplete month, calculated using the month's working days and monthly gross rate. Monthly salary × 12 ÷ 365 is not that formula. Preserve the requested fixed-rate preview, label it as a proposed settlement rate, and block its automatic use until its contractual/legal basis and historical treatment are verified. Do not present it as a statutory formula. [MOM salary calculation](https://www.mom.gov.sg/employment-practices/salary/monthly-and-daily-salary)
2. **December carryover:** placing 24–31 December work into January payroll must not silently delay December-earned salary until 02/02/2027. For a calendar-month salary period, payment is generally required within seven days after period end. Plan a separately identified early-January carryover payment by 07/01/2027, subject to verifying the actual salary period, rather than treating it as January work. Resignation final-pay deadlines take precedence over the normal pay date. [MOM paying salary](https://www.mom.gov.sg/employment-practices/salary/paying-salary)
3. **CPF month is separate from payment batch:** verify how deferred December wages and prior-month leave corrections must be declared. Do not assume January payment means January CPF. Show original wage month and any required amendment separately. [CPF wage declaration](https://www.cpf.gov.sg/employer/employer-obligations/declaring-accurate-wage-information)
4. Do not deduct unpaid leave twice, change previously paid payroll automatically, or silently clamp an excessive deduction to zero net pay. Show an exception requiring resolution. Verify permissible deduction limits and recovery treatment. [MOM deductions](https://www.mom.gov.sg/employment-practices/salary/salary-deductions)

These checks do not prevent preparing cards and entering leave; they prevent unsafe financial confirmation.

## Step-by-step payroll process

### 1. Open the payroll run

Select month and year. Show earning period, attendance cutoff, planned salary payment date and CPF contribution month. December displays 24/12/YYYY and the casual cutoff of 23/12/YYYY. Keep expected payment date separate from actual paid date.

Load employees employed during the period, including resignations during it. Full-time first, casual second, consistently ordered by name. Reuse employee settings and monthly overrides; never overwrite permanent salary settings during monthly review.

### 2. Review each full-time employee card

Show legal name and display name, employment dates, contracted salary, allowances, deductions, bank details and CPF eligibility.

Show leave dates and types for the month and the year, entitlement breakdown, annual leave used, balance, unpaid days, previous settlements and outstanding year-end settlement. Provide **Add leave** with type, dates, reason and counted days. Validate against employment dates, existing requests and the employee's working schedule. Save through a controlled leave-entry action with the reviewer recorded; do not duplicate an existing request or count rejected/pending leave as approved.

Require **2026 leave records complete** before the December settlement can be confirmed. Paid annual/medical leave remains distinct from unpaid leave. Show any annual leave above approved entitlement for review; do not silently reclassify missing or disputed dates.

List each claim with submission date, type, amount, receipt, approval and previous payment status. Existing claim-review permissions apply. Pending claims are visible but excluded; late approvals after a run closes go into an explicitly labelled supplemental run for their original submission month, not a silent duplicate in another month. December claims submitted after the 24 December run likewise remain visible for a December supplement.

Show base pay, leave settlement, allowances, approved encashment if any, CPF wages, employee CPF, other deductions, reimbursements and final bank amount. Confirm the card only when mandatory data is complete.

### 3. Review each casual employee card

Show approved work slots with branch, date, scheduled duration, attendance, paid duration and configured rate/bonus breakdown. Retain existing qualification and service rules; do not introduce new rates.

For December, only work through 23 December enters the main payment. Show 24–31 December separately as carryover, payable once in the early-January batch. Original dates determine pricing and monthly bonus qualification. If later December work changes a monthly milestone, pay only the remaining bonus difference, not a second full bonus.

Show claims, allowances, deductions, CPF and final amount in the same structure as full-time cards. No attendance or configuration load failure may quietly produce a payable legacy-rate fallback.

### 4. Confirm the consolidated list

Confirmed cards appear in one list: full-time followed by casual. Show salary, unpaid-leave settlement, allowances, encashment, reimbursements, employee CPF, employer CPF, other deductions and bank amount, with totals and exceptions.

Returning to a card is allowed. Changing leave, claims, salary, attendance or CPF inputs invalidates its confirmation. Recheck input versions when the final list is confirmed; concurrent changes require review again.

Final confirmation freezes the exact employee calculations and reserves their source records atomically. Prevent double-clicks, retries or two reviewers from creating duplicate payments or deductions.

### 5. Pay salary

Generate bank/payment information from the confirmed snapshot, not live recalculation. Review bank details, total and payment date. Record actual payment date, reference and who confirmed payment. A downloaded file does not mean salary was paid.

Mark only the successfully paid employees. Unpaid/failed rows remain actionable. Claims and encashment become paid only with the linked successful salary payment, while already reserved items cannot enter another run.

### 6. Submit and pay CPF

Display the same snapshot's actual OW/AW wages, contribution month, eligibility, rates and employee/employer contribution. Show agency funds and SDL separately where applicable; verify their rules and export format before inclusion.

Export a validated CPF EZPay-compatible file for manual submission. Record submission reference, date and CPF payment separately; no claim of automatic bank transfer or CPF filing.

CPF contributions are due at month end; the Board describes enforcement after the 14th of the following month, with stated working-day adjustments. Display both dates accurately, not “due on the 14th”. [CPF deadlines](https://www.cpf.gov.sg/employer/making-cpf-contributions)

### 7. Close and reconcile

Close when all required salary payments and CPF obligations are resolved; CPF-ineligible rows need no submission. Generate payslips from frozen values. Preserve completed records; subsequent adjustments use supplemental/reversal entries linked to the original run. Show December carryover and outstanding claims until settled.

## Calculation rules shown on cards

### Full-time salary and leave

- Complete-month base = saved contractual salary, or an explicit authorised monthly override.
- Incomplete-month pay = monthly gross rate × eligible working days ÷ scheduled working days in that month, with the applicable MOM definition and employee schedule verified. Do not use calendar-day pro-ration by default.
- Annual balance = approved entitlement − approved annual leave taken; display service/holiday adjustments separately.
- Unsettled unpaid days = approved unpaid days in the year through settlement cutoff + approved excess-annual days requiring settlement − days already settled.
- January–November show accrued unpaid leave without a new cash deduction, except resignation settlement. Prior deductions stay in history and reduce the amount left to settle.
- Requested fixed-rate preview: December salary × 12 ÷ 365 × unsettled days. Example only: S$3,650 salary and three days gives S$360.00. Not an employee's actual pay and not confirmed as a legally applicable deduction.
- If fixed-rate settlement is not applicable, calculate the verified working-day amount by the original absence month and show the year-end recovery separately; assess CPF amendments rather than reducing December CPF blindly.
- Encashment = approved encashed days × approved saved daily rate; include once, without automatically encashing all unused leave.

### Casual salary

Slot pay = configured eligible slot rate and bonuses × the existing verified attendance proportion. Paid time remains limited to the scheduled slot. Total casual wages = payable slot amounts + eligible milestone difference + wage allowances. Match attendance to the relevant slot/branch, not only the date.

### Claims and net amount

Only approved, payroll-eligible claims in the submission-month window and not already paid/reserved are included. Preserve the existing partner-business-expense exclusion. Separate true expense reimbursements from wage-like payments: the label “claim” alone does not determine CPF treatment. [CPF wage definitions](https://www.cpf.gov.sg/employer/employer-obligations/what-constitutes-wages-for-cpf-contributions)

Bank amount = salary after the applicable settlement + wage allowances + approved encashment − employee CPF − other authorised deductions + eligible reimbursements. Add reimbursements exactly once. Employer CPF is an employer cost, not a deduction from employee pay.

### CPF

Use contribution-month-effective tables, age band, citizenship/PR anniversary and approved contribution scheme. Missing or ambiguous values block confirmation instead of defaulting to citizen rates.

For 2026 citizens/third-year-and-later PRs earning above S$750: employee/employer percentages are 20/17 (55 and below), 18/16 (above 55–60), 12.5/12.5 (above 60–65), 7.5/9 (above 65–70), 5/7.5 (above 70). OW ceiling is S$8,000. Implement the official low-wage bands and first-/second-year PR tables too; load verified 2027 tables for January rather than extending 2026 rates. [CPF rates](https://www.cpf.gov.sg/employer/employer-obligations/how-much-cpf-contributions-to-pay)

Total CPF is rounded to the nearest dollar; employee share is rounded down to the dollar; employer share = total − employee share. Keep actual OW/AW wage declarations distinct from contribution ceilings and apply the annual AW ceiling when needed.

Example only, citizen aged 30, 2026 OW S$7,200, no AW: employee S$1,440; employer S$1,224; total S$2,664. Replace every old calculation path so the card, confirmation, bank amount, payslip and export agree.

## Technical implementation order

1. Reconcile historical paid claims, settled leave and CPF before enabling new settlement. Verify December settings, employee work schedules, the missing salary, payment-period timing and CPF treatment. No bulk overwrite of paid payroll.
2. Introduce one period-aware calculation service used by full-time/casual review, payment summary, payslips and CPF export. Retain pure calculation helpers for regression tests; authoritative preparation/confirmation runs through authenticated TanStack server functions and transactional Supabase operations.
3. Add only necessary persistence: `payroll_runs` (period, kind, cutoff, expected payment date, status, confirmation/payment references); `payroll_source_allocations` (run, employee, source type/record, original earning month, amount, reservation/payment/reversal state). Link employee `payroll_records` to a run; preserve existing historical IDs and JSON snapshots. Unique active source allocation prevents duplicate claims, slot pay, encashment and leave settlements. Add explicit grants, RLS and timestamps/update triggers.
4. Enforce snapshot locks in the database, not only buttons. All saves/finalization/payment actions check permissions and lock state. Payroll-card leave entry uses narrowly scoped authorisation and audit metadata; ordinary employees cannot approve their own leave or payroll.
5. Replace the review table with reusable cards and the confirmation list, reusing existing dialogs and date controls. Keep payroll employee history, leave pages, claims pages and Payment Summary connected to the same records.
6. Make server-filtered, paginated source reads with batched entitlement/attendance loads, Singapore-time month boundaries and indexes for relevant period/source queries. Surface load errors rather than guessing amounts.
7. Implement separate salary/CPF completion and supplemental-run reconciliation; validate exports against current bank/CPF requirements.

## Verification before release

- Unpaid leave: accrued but not deducted midyear; December and resignation settlement; historical deductions counted once; overlapping leave and missing-record confirmation.
- Claims: submission-month/timezone boundaries, pending/rejected exclusions, historical marker reconciliation, approved-late supplements, partial payment and no duplicate reimbursement.
- Casual: 23/24 December cutoff, original-date January carryover, no double slot/bonus payment and correct attendance matching.
- CPF: 2026/2027 tables, S$8,000 ceiling, low-wage bands, PR anniversaries/schemes, age transitions, rounding, reimbursements and AW ceiling.
- Confirmation: stale-input rejection, concurrent retry safety, paid-record lock, failed employee payments and auditable corrections.
- Desktop/phone review through confirmation and exports; rollback-only payment/permission tests. No real salary payment or CPF submission during testing.
