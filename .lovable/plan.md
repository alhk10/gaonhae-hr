# Casual payroll, annual leave and encashment

## Agreed rules

- Each casual employee can be paid **per month** or **per slot booking**.
- Monthly casual pay is the monthly salary only. Bookings remain attendance records; no slot payments or slot-count bonuses are added.
- Use the owner's chosen MOM-minimum annual leave schedule: 7 days in the first service year, rising to 14. Eligible part-time leave is expressed in hours, not whole days.
- CPF applies where required to casual monthly pay, slot pay, paid leave and leave encashment.
- Payroll cards show an encashment amount and an **Encash leave** button.
- Preserve confirmed and paid payroll, existing salary effective-month rules, original-month CPF accounting and once-only payment allocation.

## Verified starting point

- The payroll calculation currently pays casual employees from completed slots and slot-count bonuses; monthly salary calculation is selected only for full-time employees.
- The payroll card offers attendance editing to casual employees, but Add leave and Update Monthly Salary are full-time only.
- Encashment is deliberately set to zero in the payroll calculation. Unpaid processed encashment produces a warning about wage classification and annual CPF ceilings.
- The older encashment service defaults to salary divided by 22, which must not become the new payroll rate.

## Compliance safeguards

MOM defines part-time work by working hours, not the app's Casual label. Part-time annual leave begins after three months of service and is proportional to a similar full-time employee with the same length of service. Its entitlement is recorded in hours. The chosen statutory-minimum schedule will be the default, but must not override a higher contractual entitlement or a legally required comparable-full-timer entitlement. Show an explicit review warning where the comparison is unresolved; do not confirm an under-entitled card.

Record contractual weekly hours, the relevant full-time comparison hours and days, and any higher contractual leave terms. Missing hours must trigger review, not a guessed zero entitlement or an automatic 44-hour assumption. Staff working 35 hours or more require the appropriate full-time statutory treatment even if labelled Casual.

MOM's restriction on encashing leave into hourly pay for employees working 30–34 hours over at least five days must be checked. Keep that arrangement distinct from permitted settlement of unused leave on termination. Require the employee agreement and permitted reason for an in-service encashment; block an unsupported arrangement.

Sources:
- [MOM: Leave for part-time employees](https://www.mom.gov.sg/employment-practices/part-time-employment/leave)
- [MOM: Part-time encashment restriction](https://www.mom.gov.sg/faq/part-time-employment/why-cant-ptes-encash-al-if-they-work-between-30-and-34-hrs-a-week-for-at-least-5-days-a-week)
- [CPF: Part-time and casual workers](https://www.cpf.gov.sg/member/infohub/news/forum-replies/part-time-employees-are-entitled-to-cpf-contributions)
- [CPF: Wage classification](https://www.cpf.gov.sg/employer/employer-obligations/what-constitutes-wages-for-cpf-contributions)

## Implementation order

### 1. Dated casual pay settings

Add a pay-basis control on each casual payroll card, with Monthly salary or Per slot booking, salary, start date and the applicable working hours.

- Preserve current slot-based pay for existing casual employees until an explicit dated change is saved. Do not infer a change from legacy Monthly labels.
- Apply first-of-month changes in that month; a mid-month change starts next full month, matching the existing salary rule. Show both entered date and effective payroll month.
- Carry settings forward, retaining historical versions.
- Block monthly-pay confirmation if its salary or required working schedule is missing.
- Keep the attendance editor for both pay types, but label monthly employees' bookings Attendance only and never show extra payable slot amounts.

### 2. Monthly and slot calculations

- Monthly: applicable dated salary, employment-date proration where needed, allowances, approved leave and existing deductions. No slot pay or slot milestones.
- Per slot: retain completed-attendance calculations, effective pricing, qualification bonuses, slot milestones and December cutoff rules.
- No-pay leave uses MOM calculations for the applicable pay basis and original month's rates. Keep cash recovery at year-end or resignation; CPF wage corrections retain their original contribution months.
- In supplements, monthly salary is paid only once. Monthly attendance after 24 December must not generate a second monthly salary or slot payment.

### 3. Casual annual leave

Expose Add leave and a leave balance on casual cards. Use fractional hours for part-time leave and show earned, taken, reserved for encashment and remaining hours.

Calculate entitlement using:

```text
Part-time annual entitlement hours
= part-time annual working hours / comparable full-time annual working hours
  × applicable full-time annual leave days × comparable full-time hours per day
```

Apply service-year minimums, three-month eligibility and appropriate join/resignation proration. Derive annual hours from verified contractual schedules; variable schedules require a reviewed basis rather than silently treating incomplete clock records as the contract.

- Leave deducts only scheduled working hours; respect holidays, rest days and employment dates.
- Monthly paid annual leave does not reduce salary or create extra leave wages.
- Slot-paid approved annual leave is paid at the applicable basic hourly leave rate for the scheduled absent hours. Prevent a worked slot and paid leave from paying the same hours twice.
- Keep full-time leave in days and existing full-time rules unchanged.
- Show an opening-balance preview for historical casual leave, including missing schedule information. Do not silently rewrite past leave or paid payroll.

### 4. Encashment on payroll cards

Add Encash leave and an itemised amount for full-time and casual cards.

The dialog shows available days or hours, requested quantity, rate, calculation, payment month, reason and agreement confirmation.

- Full-time daily gross rate: verify MOM's applicable daily conversion, using relevant gross salary and normal working days per week, not salary divided by 22.
- Part-time amount: approved unused hours multiplied by the applicable verified gross hourly rate. Use MOM's monthly-to-hourly conversion where applicable; do not substitute an arbitrary slot average.
- Reserve the approved quantity immediately so it cannot also be taken or encashed elsewhere. Show the balance change before confirming.
- Reuse and reconcile existing unpaid processed records; never import their amounts blindly or pay an already settled record again.
- Any manual amount override requires a reason and audit history and must not bypass the lawful minimum or balance limit.
- Confirmed amounts are frozen. Cancelling an unpaid reservation restores leave once; paid corrections use adjustments, not deletion.

### 5. CPF, confirmation and payment

Classify wages using CPF rules, including encashment as OW or AW according to its earning period and payment conditions. Apply contribution-period rates, age/residency rules and relevant OW/AW ceilings. Missing annual wage information or unsupported PR schemes must block confirmation rather than produce a guessed CPF amount.

```text
Gross wages = monthly salary OR slot pay
             + allowances + eligible slot-paid leave + encashment
Bank amount = gross wages − employee CPF − deductions − leave recovery
              + eligible claim reimbursements
Employer cost = gross wages + employer CPF + reimbursements
```

The sequence remains employee cards → confirmation list → salary payment → CPF submission. Carry the same frozen values into the review, bank/CPF exports and payslip. Allocate salary, leave pay and encashment sources once, including supplements. Do not combine a cash recovery for an earlier month with a reduction of this month's CPF wages.

### 6. Verification

Add focused calculation tests and rollback database tests for:

- Monthly casual salary without slot pay or milestones, even with completed bookings.
- Slot-paid casual pay with existing rates and attendance exclusions.
- Effective-month changes and an unpaid/paid supplement with no duplicate salary.
- Three-month eligibility, service-year minimums, hourly proration, join/resignation and comparable-full-timer safeguards.
- Paid leave on monthly versus slot pay, and overlap with worked hours.
- Encashment availability, fractional hours, agreement/restriction checks, reservations, cancellation and duplicate-payment prevention.
- CPF on monthly pay, leave pay and encashment; OW/AW ceilings and December supplements.
- Existing full-time calculations, allowances, claims and frozen payroll unchanged.

Exercise the running payroll page on desktop and phone widths: edit pay type, add leave, review/confirm encashment, confirmation list and exports. Report any authenticated workflow that cannot be exercised; do not claim a live salary payment or CPF submission was tested unless it was.

## Technical details

Use dated employee pay settings and extend the existing leave/encashment records only for the requested hourly quantities, reservation state, rate basis and audit requirements. Inspect the live schema and policies before the migration; preserve legacy day-based records.

Keep calculation parity between payroll preview and guarded confirmation functions. Extend payroll bundles, source allocations and fingerprint checks so attendance, leave, pay settings and encashment changes invalidate stale confirmation. Reuse existing superadmin access checks, confirmation controls and export paths; do not create a second payroll engine or loosen staff access.

Before implementing legal formulas, verify the full current MOM salary-conversion and annual-leave guidance and CPF classification rules, including treatment of irregular schedules, rather than relying on illustrative estimates.
