# Payroll overhaul
- [x] Protect historical payroll; authenticated run snapshots, source allocations and payment locks.
- [x] MOM original-month no-pay settlement; 24 December cutoff and early-January December supplement.
- [x] Period-aware standard CPF, once-only claims, and reimbursements outside CPF wages.
- [x] Employee cards, leave entry, confirmation list, salary/CPF recording and shared frozen payslips.
- [x] Calculation/UI regressions, rollback permissions/lifecycle tests and simulated desktop/phone workflows.

## Waiting on owner data or validation
- [x] October/November 2026 claims (S$411.49) and five older approved claims (S$173.31, Jul/Sep 2025 and 30/09/2026) marked as already reimbursed following owner confirmation.
- [ ] Validate an EZPay upload file: awaiting the current CPF CSV template; review export is available.
- [ ] Enter missing salary, original working schedules and leave dates on employee cards.
- [ ] Verify real signed-in payroll end to end: authenticated external Supabase browser session unavailable here.
- [ ] Special PR graduated rates and encashment/additional-wage classification remain blocked/excluded until verified.
