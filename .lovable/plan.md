# CPF for first- and second-year permanent residents

## What is confirmed
- Payroll refuses to confirm any permanent resident within 24 months of their PR start date unless their CPF type is "F/F", and the employee form cannot save "F/F" (only "—", "F/G" and "G/G").
- A permanent resident without a PR start date is also refused, and the PR Start Date and CPF type fields are locked when the status is saved as "PR" (the form only unlocks them for "Permanent Resident Year 1/2").
- The older payroll edit screen can crash on the same refusal instead of showing a message.
- No active employee is affected today: the only PR record is a resigned full-timer with no PR start date. The block was added on purpose so CPF is never guessed, but it currently has no way out.

## Why this is a plan and not a quick fix
Clearing the block properly means adding CPF Board's graduated contribution tables (first year and second year, G/G and F/G, every age band, for 2025, 2026 and 2027). These are statutory amounts; they must be copied from CPF Board's published tables and checked, not written from memory.

## Steps
1. Add the official graduated tables to the CPF calculation: first-year and second-year PR, G/G and F/G, by age band and year, including the lower-wage formulas (S$50–S$500, S$500–S$750). Source each table from CPF Board's published rate tables and cite it beside the figures.
2. Choose the table from PR start date and contribution month: year 1 for the first 12 months, year 2 for the next 12, full rates from the third year. The year changes on the first day of the month of the PR anniversary, as CPF Board sets out.
3. Employee form: add "F/F (Full / Full)" to CPF Contribution Type, unlock PR Start Date and CPF type for any permanent-resident status including "PR", and require both for permanent residents.
4. Keep refusing only when information is truly missing (no PR start date, no CPF type, or a year without a published table), with a message naming the field to fill in on the employee record.
5. Make the same rule apply inside the guarded payroll confirmation so preview and confirmation always agree.
6. Older payroll edit screen: show the CPF message instead of failing.
7. Tests: one worked example per table and age band taken from CPF Board's calculator, the year-1 to year-2 and year-2 to full-rate switch months, F/F, missing-data messages, and unchanged citizen and work-pass results.

## Owner check before going live
You compare three sample results (one first-year G/G, one second-year G/G, one F/G) against CPF Board's online calculator before the first PR payroll is confirmed.

## Technical details
- `src/utils/cpfCalculations.ts`: extend `TABLES` with PR graduated bands keyed by scheme and PR year; `resolve()` picks the band instead of throwing; total and employee-share rounding stay as now.
- `src/types/employee.ts`, `EditEmployeeForm.tsx`, `employeeService.ts`: allow `'F/F'`; field enablement by `isPr` helper shared with the calculator.
- `payroll_internal.cpf_wages` / `payroll_confirm_run`: no rate logic in SQL today; keep the browser-prepared CPF with the existing fingerprint check, and add the PR start date and scheme to the fingerprint inputs if absent.
- `PayrollEditDialog.tsx`: wrap `calculateCPF` calls and surface the message with a toast.
- Confirmed and paid payroll records stay frozen.
