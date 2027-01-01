# January 2027 early payment exception
- [x] Align frontend and SQL deadlines through 04/01/2027; preserve prices, GST and other terms.
- [x] Verify existing-invoice, partial-payment and abandonment/retry safeguards with rollback-only SQL checks.
- [x] Submit three paid January invoice adjustments for approval and report all 42 unchanged open candidates; after adjustment approval the S$10 excess follows the existing credit-approval flow.
- [x] Nine focused regression tests, legacy discount/split-term/tax checks, rollback approval lifecycle and simulated desktop/phone fee choices passed.
- [ ] Owner to approve the three invoice adjustments, then resolve the resulting credit requests; no real payment or credit was changed automatically. Live signed-in approval UI was not checked.

# Inline payroll attendance
- [x] Inline row drafts, one atomic Save and update all, and retained drafts on failure.
- [x] Verify batch permissions, rollback, pay calculations and desktop/phone editing.

# Casual payroll and encashment
- [x] Add dated casual monthly/slot pay settings and hourly annual leave with reviewed opening balances.
- [x] Integrate guarded encashment, AW CPF review and once-only payroll confirmation; rollback salary/supplement checks passed.
- [x] Add payroll dialogs, itemised exports and separate day/hour leave displays; 74 tests passed and simulated desktop/phone dialogs checked.

# Payroll overhaul
- [x] Carry working weeks and all previous-month allowances forward until changed or removed.
- [x] Add guarded casual attendance viewing, adding, editing and removal to payroll cards.
- [x] Add owner-approved 2026 Singapore holiday correction and leave recount preview with atomic apply; real corrections await owner approval below.
- [x] Verify shared payroll calculations, permissions and locks with 59 focused tests and rollback suites; simulated desktop and phone workflows pass.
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
- [x] Save payroll card confirmations per employee, clear only a changed employee, and keep sent student-merge requests marked after rescanning.
- [x] Fix refused attendance saves/removals and holiday correction on Payroll; `payroll_permissions.sql` runs these with a signed-in administrator's own rights.

## Waiting on owner data or validation
- [ ] Enter verified casual contract/comparable hours and any missing opening leave entitlement; review annual CPF wages before encashment. No employee pay basis was changed automatically.
- [ ] Review and approve the 2026 Singapore holiday corrections and leave recount in Payroll; no real holiday or leave record has been changed yet.
- [x] October/November 2026 claims (S$411.49) and five older approved claims (S$173.31, Jul/Sep 2025 and 30/09/2026) marked as already reimbursed following owner confirmation.
- [ ] Validate an EZPay upload file: awaiting the current CPF CSV template; review export is available.
- [ ] Enter missing salary, original working schedules and leave dates on employee cards.
- [ ] Verify real signed-in payroll end to end: authenticated external Supabase browser session unavailable here.
- [ ] Special PR graduated rates and low-wage AW cases need verified tables before confirmation; encashment AW support is now available with annual-wage review.

## Payroll to payslips and unlocking
- [x] Guarded employee-specific reopening, retained payment records and reconfirmation.
- [x] Latest payslip on every payroll/payslip screen, consistent periods and downloads.
- [x] 93 regression tests, rollback unlocking/permissions/lifecycle checks, and sample desktop/phone PDF downloads; real signed-in browser check remains unavailable.

## Past months in Payroll
- [x] Year overview and read-only saved month details; totals for all 13 past months match the saved records.
- [x] Staff already paid for a month cannot be paid again in its main payroll; an unused open payroll no longer blocks a supplement.
- [ ] Owner to check staff with no recorded payment (Nov 2025, Feb, Jun, Oct and Nov 2026) and record or make those payments through **Process these staff**.

## Request identity and invoice links
- [x] Preserve deletion-request names and invoice details and close the orphaned request without guessing its invoice.
- [x] Close obsolete requests after every invoice deletion and return real linked invoice ids on /access.
- [x] Restore shortage student links, customer names and saved identity in dashboard and phone cards; reset invoice windows on switch.
- [x] Verify rollback request lifecycle, approval/refund outcomes, 15 regression tests and simulated desktop/phone links. Real signed-in checks are unavailable for this external Supabase project.

## Dynamic PayNow QR and bank matching
- [x] UEN setting, reserved payment IDs and the "payment ID already used" hold.
- [x] QR with a red 10-minute countdown on every Singapore PayNow screen; QR without expiry on unpaid Singapore invoice PDFs.
- [x] Payment ID read from screenshots; bank transfers matched by exact amount and receipt time; bank page labels; Unlink repaired.
- [x] Rollback SQL tests, unit tests and simulated desktop/phone checks of /hello, rental and the invoice PDF. Competition, seminar, Limited Edition, staff and portal windows share the card but were not opened one by one.
- [x] One-time match since 01/11/2026: 448 of 718 transfers confirmed, 270 left for staff (list in Files).
- [ ] Owner to scan a test QR with DBS, OCBC and UOB, rescan a saved copy after 10 minutes, and pay S$1 before publishing.

## Locked PayNow payment details
- [x] Lock supplied QR amounts and preserve the payment ID on screens and PDFs; explain static fallback limitations.
- [x] Eleven regression tests and simulated desktop/phone /hello, rental and PDF checks verify locked amounts, unchanged payment IDs and expiry.
- [ ] Owner to check amount/reference editing in DBS, OCBC and UOB; bank-app reference controls cannot be enforced by the website.
