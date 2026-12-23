# Payroll, leave and claims overhaul

## Outcome and confirmed rules

One process: full-time employee cards → casual employee cards → confirmation list → salary payment → CPF submission/payment → close. Every screen, payslip and export uses the same saved figures.

- Salary: second day of the following month; December on 24 December.
- December casual payment covers work through 24 December. Work on 25–31 December goes into January payroll, retaining original work dates.
- Claims: only approved claims submitted in the payroll month; later submissions wait for their own submission month, not the receipt month.
- Unpaid leave deductions: settle in December or the resignation month, not monthly.
- No-pay leave: use MOM calculations, not the previously proposed fixed December-salary rate.
- Missing leave dates: enter on each payroll card and save as genuine records visible in Leave Management.
- Preserve paid payroll; corrections remain separate and auditable.

## Verified starting point

Live checks: two 2026 leave requests, one employee, 14 days; no December payroll records; one missing full-time salary. 73 of 106 claims have payroll-month markers; reconcile missing markers, not assume unpaid.

Code uses calendar-day leave/pro-ration, outdated CPF and multiple calculation paths. Casual claims enter CPF wages; claim selection ignores paid markers. Saves can unlock records; finalization locks only the period summary. Payroll/claims/leave permissions differ.

## Financial safeguards

- Use MOM incomplete-month calculations for authorised no-pay leave: original-month gross rate and working days. Settle outstanding amounts at year end/resignation; verify recovery and prior deductions. [MOM calculations](https://www.mom.gov.sg/employment-practices/salary/monthly-and-daily-salary)
- January carryover must not silently delay December-earned pay to 02/02/2027. For a calendar-month period, plan an early-January batch by 07/01/2027, subject to verifying the actual salary period. Resignation final-pay deadlines override normal dates. [MOM timing](https://www.mom.gov.sg/employment-practices/salary/paying-salary)
- Verify CPF attribution/amendments for December carryover and prior-month leave recovery; payment batch does not determine wage month. [CPF declarations](https://www.cpf.gov.sg/employer/employer-obligations/declaring-accurate-wage-information)
- Verify recovery limits; prevent double deductions and never silently clamp excessive deductions to zero pay. [MOM deductions](https://www.mom.gov.sg/employment-practices/salary/salary-deductions)

Prepare cards, but block unsafe confirmation.

## Full process

### 1. Open the run

Select month/year. Show earning period, attendance cutoff, planned payment date and CPF month. December shows 24/12/YYYY and casual cutoff 24/12/YYYY. Include employees employed during the period, including resignations, full-time then casual, ordered by name. Monthly overrides do not change permanent salary defaults.

### 2. Review full-time cards

Show employment/salary/bank/CPF details, allowances/deductions, leave dates/types, entitlement/balance and prior/outstanding settlements.

**Add leave** saves audited type/date/reason/day records after employment/schedule/overlap validation. Preserve existing requests; exclude pending/rejected leave. Require **2026 leave records complete**. Keep paid leave separate; review disputed/excess days.

List claims with submission date, type, amount, receipt, approval and previous payment. Existing claim-review permissions apply. Pending claims are visible but excluded. Late approvals and December claims submitted after the 24 December run use a labelled supplement for their original submission month.

Show the complete calculation and **Confirm employee**. Missing required data or unresolved financial exceptions block confirmation.

### 3. Review casual cards

Show slots, branches, dates, durations and configured rate/bonuses. Keep qualification/service rules. December covers completed work through 24 December; 25–31 December is early-January carryover. If payment precedes final attendance on the 24th, show the unpaid difference in a supplement; never estimate attendance. Original dates determine prices/milestones; pay only bonus differences. Load failures cannot create fallback pay.

Show claims, deductions, CPF and bank amount.

### 4. Confirm the list

List confirmed employees in the same order, with calculation columns, totals and exceptions. Changes invalidate confirmation. Recheck input versions, freeze calculations and reserve sources atomically; concurrent retries cannot duplicate payments/deductions.

### 5. Pay salary

Generate bank information from the frozen snapshot. Review total/bank details/date; record actual payment date/reference and reviewer. Export does not mean paid. Mark successful employee payments only; failures stay open. Claims/encashment become paid with their linked successful salary payment, while reservations prevent reuse.

### 6. Submit and pay CPF

Display snapshot OW/AW, contribution month, rates and employee/employer CPF. Verify separate agency-fund/SDL rules and export format. Export validated CPF EZPay information for manual submission; record submission and payment separately. No automatic bank transfer or filing.

CPF is due at month end; enforcement follows the 14th of the next month with working-day exceptions. Display both dates accurately. [CPF deadlines](https://www.cpf.gov.sg/employer/making-cpf-contributions)

### 7. Close and reconcile

Close when salary and applicable CPF obligations are resolved. Payslips use frozen figures. Corrections are linked supplements/reversals, never overwrites. Carryover/outstanding claims remain visible until settled.

## Calculations shown to the reviewer

### Salary and leave

- Complete-month base = contractual salary or authorised monthly override.
- Incomplete-month pay = monthly gross rate × eligible working days ÷ scheduled working days, using verified MOM definitions and the employee's schedule.
- Annual balance = approved entitlement − approved annual leave; show service/holiday adjustments separately.
- Unsettled unpaid days = approved unpaid days + approved excess-annual days requiring settlement − days already settled, through the year-end/resignation cutoff.
- January–November accrue days without new deductions, except resignation. Historical deductions remain and reduce outstanding settlement.
- No-pay leave amount for each original month = monthly gross rate × approved no-pay working days ÷ scheduled working days. Exclude rest/non-working days; include public holidays falling on normal working days in the denominator. Year-end/resignation recovery = sum of these amounts − amounts already deducted. Example only: S$3,000 gross, 22 working days, two no-pay days → S$272.73. Use original-month rates, not December salary for all absences; assess CPF amendments separately.
- Encashment = approved days × approved saved daily rate, included once; never automatically encash all unused leave.

### Casual wages, claims and bank amount

Slot pay = configured eligible rate/bonuses × existing verified attendance proportion, limited to scheduled time. Wages = payable slots + eligible milestone difference + wage allowances. Match attendance by slot/branch, not date alone.

Claims must be approved, payroll-eligible, submitted within Singapore-time month boundaries and not already paid/reserved. Preserve partner-business-expense exclusions. Separate true reimbursements from wage-like claims for CPF. [CPF wages](https://www.cpf.gov.sg/employer/employer-obligations/what-constitutes-wages-for-cpf-contributions)

Bank amount = salary after applicable settlement + wage allowances + approved encashment − employee CPF − authorised deductions + eligible reimbursements. Reimbursements enter once; employer CPF is not an employee deduction.

### CPF

Use contribution-month tables, age band, citizenship/PR anniversary and scheme. Missing/ambiguous data blocks confirmation.

2026 citizens/third-year-and-later PRs above S$750: employee/employer percentages 20/17 (≤55), 18/16 (>55–60), 12.5/12.5 (>60–65), 7.5/9 (>65–70), 5/7.5 (>70); OW ceiling S$8,000. Implement official low-wage and first-/second-year PR tables; verify 2027 tables. [CPF rates](https://www.cpf.gov.sg/employer/employer-obligations/how-much-cpf-contributions-to-pay)

Total CPF: nearest dollar; employee share: round down to dollar; employer = total − employee. Keep actual OW/AW declarations separate from ceilings; apply annual AW ceiling.

Example only: citizen aged 30, 2026 OW S$7,200, no AW → employee S$1,440, employer S$1,224, total S$2,664. Replace every old calculation path.

## Technical implementation order

1. Reconcile historical claims, leave deductions and CPF; verify schedules, salary gaps and timing. Do not rewrite paid history.
2. One period-aware calculation service for cards, Payment Summary, payslips and exports, with pure test helpers and authenticated TanStack server functions for transactional confirmation.
3. Add `payroll_runs` (period, kind, cutoff, payment date, status/references), `payroll_source_allocations` (run, employee, source, earning month, amount, reservation/payment/reversal state) and a run link on `payroll_records`. Preserve historical snapshots; enforce unique active source allocations, grants, RLS and timestamps/update triggers.
4. Enforce locks and scoped permissions for saves, leave entry, confirmation and payment. Reuse controls and connect payroll, leave and claims to the same records.
5. Batched/paginated reads, Singapore-time boundaries and relevant indexes; explicit load errors. Separate salary/CPF completion and supplements.

## Verification before release

Test leave accrual/settlement/overlaps; claims boundaries/late approvals/paid markers; December cutoff/carryover/bonuses; CPF years/ceilings/PR/age/low-wage/rounding/AW; concurrency, stale confirmations, locks and failed payments.

Check desktop/phone review through confirmation and exports, plus rollback-only payment/permission tests. No real salary payment or CPF submission during testing.
