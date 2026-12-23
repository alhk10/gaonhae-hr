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

Live data: two 2026 leave requests, one employee, 14 days; no December payroll records; one December-employed full-time employee lacks a positive salary. Of 106 claims submitted in 2026, 73 have payroll-month markers; reconcile missing markers against saved payroll, not assumptions.

Code: leave deduction/pro-ration uses calendar days; CPF uses a S$6,800 ceiling, older rates, cents rounding and inconsistent PR handling. Casual claims enter CPF gross wages. Claims selection does not exclude prior payment markers. Employee saves can unlock records; finalization updates only the period summary. Payroll, claims and leave have separate access rules.

## Financial safeguards

- MOM calculates authorised no-pay leave as incomplete-month pay using monthly gross rate and working days. Salary × 12 ÷ 365 is not that formula. Show your fixed-rate proposal, but block automatic use until its contractual/legal basis and prior deductions are checked; otherwise use verified original-month amounts with separate recovery. [MOM calculations](https://www.mom.gov.sg/employment-practices/salary/monthly-and-daily-salary)
- January carryover must not silently delay December-earned pay to 02/02/2027. For a calendar-month period, plan an early-January batch by 07/01/2027, subject to verifying the actual salary period. Resignation final-pay deadlines override normal dates. [MOM timing](https://www.mom.gov.sg/employment-practices/salary/paying-salary)
- Verify CPF attribution/amendments for December carryover and prior-month leave recovery; payment batch does not determine wage month. [CPF declarations](https://www.cpf.gov.sg/employer/employer-obligations/declaring-accurate-wage-information)
- Verify recovery limits; prevent double deductions and never silently clamp excessive deductions to zero pay. [MOM deductions](https://www.mom.gov.sg/employment-practices/salary/salary-deductions)

Prepare cards while checks are pending, but block unsafe financial confirmation.

## Full process

### 1. Open the run

Select month/year. Show earning period, attendance cutoff, planned payment date and CPF month. December shows 24/12/YYYY and casual cutoff 23/12/YYYY. Include employees employed during the period, including resignations, full-time then casual, ordered by name. Monthly overrides do not change permanent salary defaults.

### 2. Review full-time cards

Show name, employment dates, salary, bank details, allowances, deductions and CPF eligibility. Show monthly/yearly leave dates/types, entitlement, days used/balance, previous deductions and outstanding settlement.

**Add leave** collects type, dates, reason and counted days, validates employment/schedule/overlaps, and saves audited leave records. Preserve existing requests; pending/rejected leave is excluded. Require **2026 leave records complete** before settlement. Keep paid annual/medical leave separate; review excess annual leave rather than silently reclassifying missing/disputed records.

List claims with submission date, type, amount, receipt, approval and previous payment. Existing claim-review permissions apply. Pending claims are visible but excluded. Late approvals and December claims submitted after the 24 December run use a labelled supplement for their original submission month.

Show the complete calculation and **Confirm employee**. Missing required data or unresolved financial exceptions block confirmation.

### 3. Review casual cards

Show approved slots with branch/date, scheduled/attended/paid duration and configured rates/bonuses. Retain existing qualification/service rules. December main pay covers work through 23 December; 24–31 December appears as early-January carryover. Original dates determine prices and monthly milestone qualification; pay only a remaining bonus difference. Attendance/configuration failures cannot silently create legacy-rate pay.

Show claims, deductions, CPF and bank amount consistently with full-time cards.

### 4. Confirm the list

Confirmed cards enter a full-time-then-casual list showing salary, leave settlement, allowances, encashment, reimbursements, employee/employer CPF, deductions and bank amounts, with totals/exceptions. Changes invalidate card confirmation. Final confirmation rechecks versions, freezes calculations and reserves source records atomically. Concurrent reviewers/retries cannot duplicate payments or deductions.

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
- Proposed fixed-rate preview = December salary × 12 ÷ 365 × unsettled days. Example only: S$3,650 and three days = S$360.00; not actual pay or a verified statutory deduction. If inapplicable, calculate original-month amounts and CPF amendments separately.
- Encashment = approved days × approved saved daily rate, included once; never automatically encash all unused leave.

### Casual wages, claims and bank amount

Slot pay = configured eligible rate/bonuses × existing verified attendance proportion, limited to scheduled time. Wages = payable slots + eligible milestone difference + wage allowances. Match attendance by slot/branch, not date alone.

Claims must be approved, payroll-eligible, submitted within Singapore-time month boundaries and not already paid/reserved. Preserve partner-business-expense exclusions. Separate true reimbursements from wage-like claims for CPF. [CPF wages](https://www.cpf.gov.sg/employer/employer-obligations/what-constitutes-wages-for-cpf-contributions)

Bank amount = salary after applicable settlement + wage allowances + approved encashment − employee CPF − authorised deductions + eligible reimbursements. Reimbursements enter once; employer CPF is not an employee deduction.

### CPF

Use contribution-month-effective tables, age band, citizenship/PR anniversary and approved scheme. Missing/ambiguous values block confirmation rather than defaulting to citizen rates.

For 2026 citizens/third-year-and-later PRs above S$750: employee/employer percentages are 20/17 (55 and below), 18/16 (above 55–60), 12.5/12.5 (above 60–65), 7.5/9 (above 65–70), 5/7.5 (above 70). OW ceiling: S$8,000. Implement official low-wage bands and first-/second-year PR tables too; verify 2027 tables for January. [CPF rates](https://www.cpf.gov.sg/employer/employer-obligations/how-much-cpf-contributions-to-pay)

Round total CPF to nearest dollar; employee share down to whole dollar; employer share = total − employee share. Keep actual OW/AW declarations distinct from contribution ceilings; apply annual AW ceiling when needed.

Example only: citizen aged 30, 2026 OW S$7,200, no AW → employee S$1,440, employer S$1,224, total S$2,664. Replace old calculation paths so cards, confirmation, bank amount, payslip and CPF export agree.

## Technical implementation order

1. Reconcile historical claims/settled leave/CPF; verify schedules, missing salary, payment timing and settlement treatment. Never bulk rewrite paid payroll.
2. One period-aware calculation service for cards, payment summary, payslips and exports. Pure helpers for tests; authoritative preparation/confirmation through authenticated TanStack server functions and transactional Supabase operations.
3. Necessary persistence only: `payroll_runs` (period, kind, cutoff, expected payment date, status, confirmation/payment references); `payroll_source_allocations` (run, employee, source type/record, original earning month, amount, reservation/payment/reversal state); run link on `payroll_records`. Preserve historical IDs/JSON snapshots. Unique active source reservations prevent duplicate claims, work, encashment and settlement. Add grants, RLS and timestamps/update triggers.
4. Enforce locks/permissions on all saves, confirmation and payment. Narrowly authorise/audit payroll-card leave entry; employees cannot approve themselves.
5. Reuse dialogs/date controls; connect cards, payroll history, leave, claims and Payment Summary to the same records.
6. Server-filtered/paginated, batched reads with Singapore-time boundaries and relevant indexes. Surface errors, not guessed figures.
7. Separate salary/CPF completion, supplements and validated exports.

## Verification before release

Tests: deferred/year-end/resignation leave and prior settlements; overlapping leave and missing-record confirmation; claims boundaries/late approvals/paid markers; December cutoff/carryover/milestone differences; CPF 2026/2027, ceilings, low-wage/PR/age bands, rounding, reimbursements and AW; concurrent retry safety, stale confirmation, locks and failed payments.

Check desktop/phone review through confirmation and exports, plus rollback-only payment/permission tests. No real salary payment or CPF submission during testing.
