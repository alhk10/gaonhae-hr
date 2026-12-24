# Payroll overhaul
- [x] Add month-only and dated recurring allowances to payroll cards; shared server totals, protected legacy saves and itemised payslips. 45 tests and rollback checks passed; simulated desktop/phone saves and downloads checked. Real signed-in verification remains below.
- [x] Add Resigned and Update Monthly Salary dialogs with guarded saves.
- [x] Integrate dated salary history, original-month calculations and locked-payroll safeguards.
- [x] Verify salary/resignation rules with 36 tests, rollback SQL checks and simulated desktop/phone dialogs; real signed-in access remains unverified below.
- [x] Protect historical payroll; authenticated run snapshots, source allocations and payment locks.
- [x] MOM original-month no-pay settlement; 24 December cutoff and early-January December supplement.
- [x] Period-aware standard CPF, once-only claims, and reimbursements outside CPF wages.
- [x] Employee cards, leave entry, confirmation list, salary/CPF recording and shared frozen payslips.
- [x] Calculation/UI regressions, rollback permissions/lifecycle tests and simulated desktop/phone workflows.
- [x] Leave fixes: payroll card asks for a missing working week with the leave and shows specific reasons; Add Bulk Leave always approves, splits days over the annual limit into no-pay leave, skips only real conflicts. Rollback SQL checks and 49 tests pass; not checked in a signed-in browser.

## Waiting on owner data or validation
- [x] October/November 2026 claims (S$411.49) and five older approved claims (S$173.31, Jul/Sep 2025 and 30/09/2026) marked as already reimbursed following owner confirmation.
- [ ] Validate an EZPay upload file: awaiting the current CPF CSV template; review export is available.
- [ ] Enter missing salary, original working schedules and leave dates on employee cards.
- [ ] Verify real signed-in payroll end to end: authenticated external Supabase browser session unavailable here.
- [ ] Special PR graduated rates and encashment/additional-wage classification remain blocked/excluded until verified.
