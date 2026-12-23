# Payroll, leave and claims overhaul

## Outcome and confirmed rules

One process: full-time employee cards → casual employee cards → confirmation list → salary payment → CPF submission/payment → close. Every screen, payslip and export uses the same saved figures.

- Salary: second day of the following month; December on 24 December.
- December casual payment covers work through 23 December. Work on 24–31 December goes into January payroll, retaining original work dates.
- Claims: only approved claims submitted in the payroll month; later submissions wait for their own submission month, not the receipt month.
- Unpaid leave deductions: settle in December or the resignation month, not monthly.
- Year-end valuation: December salary at a fixed rate. The previously proposed interpretation was monthly salary × 12 ÷ 365; safeguard below applies.
- Missing leave dates: enter on each payroll card and save as genuine records visible in Leave Management.
- Preserve paid payroll; corrections remain separate and auditable.

## Verified starting point

Code and live data checked for this plan show:

- Two 2026 leave requests cover one employee and total 14 days. Missing records cannot be assumed to mean zero leave.
- No December payroll records yet; one December-employed full-time employee has no positive base salary.
- Of 106 claims submitted in 2026, 73 have a payroll-month marker. A missing marker is not proof of non-payment; reconcile saved payroll first.
- Unpaid-leave deductions and join/resignation pro-ration use calendar days. Excess annual leave enters monthly deductions.
- CPF uses a S$6,800 ceiling, older age rates and cents rounding. PR handling and duplicated calculation paths need correction.
- The casual service passes claims as gross wages to CPF. Genuine reimbursements must be separated.
- Claims selection filters submission dates but does not exclude an existing payment marker or explicitly use Singapore-time month boundaries.
- Employee saves write an unlocked flag; finalization updates the period-summary record only. Enforce locks on the entire confirmed run.
- Access rules distinguish payroll, claims and leave administrators. Card entry must not grant unrestricted leave/claims management to payroll users.

## Financial safeguards

1. **Fixed leave rate:** MOM treats authorised no-pay leave as an incomplete month, using monthly gross rate and the month's working days. Salary × 12 ÷ 365 is not that formula. Show the requested fixed-rate preview as proposed, not statutory; block its automatic use until its contractual/legal basis and prior deductions are checked. If inapplicable, use verified original-month calculations and a separate settlement. [MOM calculations](https://www.mom.gov.sg/employment-practices/salary/monthly-and-daily-salary)
2. **December carryover:** January payroll must not silently defer December-earned pay to 02/02/2027. For a calendar-month salary period, salary is generally payable within seven days after period end. Plan an early-January carryover batch by 07/01/2027, subject to verifying the actual salary period. Resignation final-pay deadlines override normal dates. [MOM payment timing](https://www.mom.gov.sg/employment-practices/salary/paying-salary)
3. **CPF attribution:** wage month and payment batch are separate. Verify deferred December wages and historical leave recovery before declaring CPF; never assume January payment means January CPF or reduce December CPF by an annual recovery automatically. [CPF declarations](https://www.cpf.gov.sg/employer/employer-obligations/declaring-accurate-wage-information)
4. Prevent repeated deductions; verify permitted recovery/limits. Do not silently clamp excessive deductions to zero net pay or alter previously paid records. [MOM deductions](https://www.mom.gov.sg/employment-practices/salary/salary-deductions)

Cards and leave entry can be prepared while these checks are pending, but unsafe financial confirmation is blocked.

## Full process

### 1. Open the run

Select month/year. Show earning period, attendance cutoff, planned payment date and CPF month. December shows 24/12/YYYY and casual cutoff 23/12/YYYY. Include employees employed during the period, including resignations, full-time first then casual, ordered by name. Use employee settings and monthly overrides without changing permanent salary defaults.

### 2. Review full-time cards

Each card shows name, employment dates, contracted salary, bank details, allowances, deductions and CPF eligibility.

Show monthly/yearly leave dates and types, entitlement breakdown, annual days used/balance, unpaid days, previous deductions and outstanding settlement. **Add leave** collects type, dates, reason and counted days; validate employment dates, working schedule and overlapping requests. Save through a controlled, audited action. Preserve existing requests; pending/rejected leave does not count as approved.

Require **2026 leave records complete** before year-end settlement. Separate paid annual/medical leave from unpaid leave. Show excess annual leave for review; do not silently reclassify missing or disputed records.

List claims individually with submission date, type, amount, receipt, approval and prior payment. Keep existing claim-review permissions. Pending claims are visible but excluded. Claims approved after a run closes use an explicitly labelled supplemental run for their original submission month. December claims submitted after the 24 December main run remain visible for a December supplement.

Show the complete calculation and **Confirm employee**. Missing salary, bank/CPF data or unresolved financial exceptions block confirmation.

### 3. Review casual cards

Show approved work slots with branch/date, scheduled and attended duration, paid duration, configured rate and bonus breakdown. Retain existing qualification/service rules; no new hardcoded rates.

December main pay includes work through 23 December. Show 24–31 December carryover separately, payable once in early January. Use original work dates for pricing and monthly bonus qualification; pay only a remaining milestone-bonus difference, never a second full bonus.

Claims, deductions, CPF and bank amount follow the same structure. Attendance/configuration failures cannot silently create legacy-rate pay.

### 4. Confirm the list

Confirmed cards enter one list, full-time followed by casual. Show salary, leave settlement, allowances, encashment, reimbursements, employee/employer CPF, deductions and bank amount, with totals and exceptions.

Returning to cards is allowed. Input changes invalidate confirmation. Final confirmation rechecks input versions, freezes each calculation and atomically reserves its source records. Concurrent reviewers, double-clicks and retries must not duplicate payments or deductions.

### 5. Pay salary

Generate bank information from the confirmed snapshot, not a live recalculation. Review bank details, total and planned date. Record actual payment date/reference and reviewer. Exporting a file does not mark salary paid.

Mark only successfully paid employees; failed/unpaid rows stay open. Claims and encashment become paid with their linked successful salary payment; reserved items cannot enter another run meanwhile.

### 6. Submit and pay CPF

Display snapshot OW/AW wages, contribution month, eligibility, rates and employee/employer contributions. Agency funds/SDL remain separate, with rules and export format verified before inclusion.

Export validated CPF EZPay-compatible information for manual submission. Record submission reference/date separately from CPF payment. No automatic bank transfer or filing is included.

CPF is due at month end; the Board describes enforcement after the 14th of the following month, with working-day exceptions. Display both dates accurately. [CPF deadlines](https://www.cpf.gov.sg/employer/making-cpf-contributions)

### 7. Close and reconcile

Close after required salary payments and CPF obligations are resolved; CPF-ineligible employees need no submission. Produce payslips from frozen figures. Corrections use linked supplements/reversals, not overwriting paid history. Keep carryover and outstanding claims visible until settled.

## Calculations shown to the reviewer

### Salary and leave

- Complete-month base = contractual salary or authorised monthly override.
- Incomplete-month pay = monthly gross rate × eligible working days ÷ scheduled working days in the month, using verified MOM definitions and the employee's schedule, not calendar-day pro-ration.
- Annual balance = approved entitlement − approved annual leave; show service/holiday adjustments separately.
- Unsettled unpaid days = approved unpaid days through settlement cutoff + approved excess-annual days requiring settlement − days already settled.
- January–November accrue unpaid days without a new deduction, except resignation settlement. Prior deductions reduce the outstanding settlement and remain in history.
- Requested fixed-rate preview = December salary × 12 ÷ 365 × unsettled days. Example only: S$3,650 and three days gives S$360.00. Not actual employee pay or a verified statutory deduction.
- If fixed-rate recovery is inapplicable, calculate each original absence month's verified amount and show recovery separately; assess CPF amendments.
- Encashment = approved encashed days × approved saved daily rate, included once. Do not automatically encash all unused leave.

### Casual wages and claims

Slot pay = configured eligible rate/bonuses × existing verified attendance proportion, limited to scheduled time. Casual wages = payable slot amounts + eligible milestone difference + wage allowances. Match attendance to the relevant slot/branch, not date alone.

Include only approved payroll-eligible claims in Singapore-time submission-month boundaries, excluding paid/reserved items. Preserve partner-business-expense exclusions. Separate true expense reimbursements from wage-like payments; a “claim” label alone does not determine CPF treatment. [CPF wages](https://www.cpf.gov.sg/employer/employer-obligations/what-constitutes-wages-for-cpf-contributions)

Bank amount = salary after applicable settlement + wage allowances + approved encashment − employee CPF − other authorised deductions + eligible reimbursements. Add reimbursements once. Employer CPF is an employer cost, not an employee deduction.

### CPF

Use contribution-month-effective tables, age band, citizenship/PR anniversary and approved scheme. Missing/ambiguous values block confirmation rather than defaulting to citizen rates.

For 2026 citizens/third-year-and-later PRs above S$750: employee/employer percentages are 20/17 (55 and below), 18/16 (above 55–60), 12.5/12.5 (above 60–65), 7.5/9 (above 65–70), 5/7.5 (above 70). OW ceiling: S$8,000. Implement official low-wage bands and first-/second-year PR tables too; verify 2027 tables for January. [CPF rates](https://www.cpf.gov.sg/employer/employer-obligations/how-much-cpf-contributions-to-pay)

Round total CPF to nearest dollar; employee share down to whole dollar; employer share = total − employee share. Keep actual OW/AW declarations distinct from contribution ceilings; apply annual AW ceiling when needed.

Example only: citizen aged 30, 2026 OW S$7,200, no AW → employee S$1,440, employer S$1,224, total S$2,664. Replace old calculation paths so cards, confirmation, bank amount, payslip and CPF export agree.

## Technical implementation order

1. Reconcile historical claims, settled leave and CPF; verify schedules, missing salary, December timing and settlement treatment. No bulk rewriting of paid payroll.
2. Create one period-aware calculation service for review, payment summary, payslips and CPF export. Pure helpers support tests; authoritative preparation/confirmation uses authenticated TanStack server functions and transactional Supabase operations.
3. Add only necessary persistence: `payroll_runs` (period, kind, cutoff, expected payment date, status, confirmation/payment references), `payroll_source_allocations` (run, employee, source type/record, original earning month, amount, reservation/payment/reversal state), and a run link on employee `payroll_records`. Keep historical IDs and JSON snapshots. Unique active source reservations prevent duplicate claims, work, encashment and settlement. Add grants, RLS and timestamps/update triggers.
4. Enforce snapshot locks and permission checks for every save, confirmation and payment. Narrowly authorise/audit payroll-card leave entry; employees cannot approve their own leave/payroll.
5. Reuse existing dialogs/date controls in cards and confirmation list. Keep payroll history, leave pages, claims pages and Payment Summary on the same records.
6. Use server-filtered/paginated reads, batched entitlement/attendance loads, Singapore-time boundaries and relevant indexes. Surface errors rather than guessing figures.
7. Add separate salary/CPF completion, supplemental reconciliation and validated exports.

## Verification before release

Test deferred/year-end/resignation leave and prior deductions; overlapping leave and missing-record confirmation; claims month boundaries, late approvals, paid markers and no double reimbursement; December 23/24 cutoff, carryover and milestone differences; CPF 2026/2027, ceiling, low-wage/PR/age bands, rounding, reimbursements and AW; concurrent retry safety, stale confirmation, locks and failed payments.

Exercise desktop/phone review through confirmation and exports, plus rollback-only payment/permission tests. No real salary payment or CPF submission during testing.
