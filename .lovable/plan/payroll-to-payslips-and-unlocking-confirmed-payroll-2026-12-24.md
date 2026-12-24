# Payroll to payslips, and unlocking confirmed payroll

## What I found

**Payslips**

- December payroll does save payslip records: 8 staff, 7 of them marked paid. They are hard to find because the new payroll saves the month as "2026-12", while older payslips say "November 2026". The payslip pages sort by month name, so December drops to the bottom of the 2026 list.
- Staff's own payslip pages use the older payslip layout. It leaves out December's no-pay leave recovery, encashment, payment date and reference, and a casual employee's work dates.
- The payslip buttons in Payroll appear only at the last step, "Close".
- The payslip list also holds 129 old working copies (months shown as "02", "07", "08" and "09"), all showing S$0. 13 of them hold pay but have no matching paid record.
- 9 paid records from July to September 2026 have no figures saved, so they show S$0. Each has a matching working copy with figures.
- The download button in an employee's Payroll History does nothing.

**Unlocking**

- There is no unlock anywhere. Once locked, the month refuses every change.
- December was locked with 8 of 28 staff. The other 20 cannot be added to it. Four of them have December bookings (RYAN GOH 14, LEE YAN XUAN 4, JASON LU 2, CHLOE ZI LIN YEOH 2), and five are full-time.
- A December supplement cannot be confirmed yet either, because ALVIN LEE's salary is not recorded as paid.
- No CPF submission is recorded for December.

## Part A: Payroll flows into payslips

1. A payslip appears for managers as soon as payroll is locked, marked **Awaiting payment**, then **Paid** with the payment date and reference.
2. Staff see their payslip once their salary is recorded as paid, so nobody receives a payslip that is still being corrected.
3. Every page shows the month the same way ("December 2026"), newest first, with one filter entry per month. A supplement is a separate payment, so it keeps its own labelled payslip.
4. All pages download the same payslip, in the current company layout with the logo. It shows salary, allowances, encashment, no-pay leave recovery, claims, deductions, CPF, bank amount, salary period, payment date and reference, plus work dates for casual staff.
5. Payroll gets a **Payslip** button beside each employee from the payment step onwards, and a **View payslips** link that opens that month.
6. The old working copies leave the normal list. Managers can still find them under a **Not confirmed** filter; nothing is deleted.
7. The 9 paid records without figures show the figures from their matching working copy, labelled "from saved working record". The saved records are not changed.
8. Only the latest payslip is saved for each month. After an unlock and change, the new payslip replaces the old one and reads as a normal payslip: new totals, latest payment date and reference, with no difference, top-up, repayment or "corrected" note.
9. The yearly totals count only the selected year. The Payroll History download button works.

## Part B: Unlock payroll for editing

### Unlocking

- An **Unlock for editing** button appears on a locked month. You tick the employees to unlock, enter a reason and confirm. Everyone else stays locked.
- You can also reopen the month without unlocking anyone, just to add staff who were left out, such as the 20 in December.
- For anyone already marked paid, you choose one of these each time:
  - **Payment was not made:** the payment record is cancelled. You record it again after editing.
  - **Payment was already sent:** the amount, date and reference are kept. After you lock again, the Payroll payment step shows the difference so you can settle it.
- The people who can lock payroll can unlock it.

### Editing and locking again

- An unlocked employee's card works like any draft card: salary, working week, allowances, leave, attendance, encashment and claims can all be changed.
- Their earlier confirmation is cleared, so the card must be reviewed again. Employees who stay locked keep their exact figures.
- The month cannot be locked again while an unlocked employee is still unreviewed.
- Locking a month with staff left out first shows their names and asks you to confirm.

### Payments after a change

This appears only to payroll administrators on the Payroll payment step, never on the payslip.

| New pay compared with amount already sent | What Payroll shows |
|---|---|
| Same | Paid, with the original date and reference |
| Higher | "S$X still to pay", with a button to record the top-up |
| Lower | "S$X overpaid", with a button to record the repayment. It is never deducted automatically from another month |

### Safeguards

- Earlier payslips are not kept. Payroll keeps only an activity record: who unlocked it, when, why, the old and new bank amounts, and the payment and CPF references already recorded. Money already sent stays traceable this way.
- While an employee is unlocked, their payslip is hidden until payroll is locked again. If the payment was already sent, staff see the new payslip straight after locking; if it was cancelled, they see it once payment is recorded.
- Claims, attendance and encashment in the unlocked pay are released, then counted once when it is locked again.
- If the employee has a later locked month or a supplement for the same month, that one must be unlocked first. The message names it.
- If CPF was already submitted, the earlier reference is kept and Payroll shows the CPF difference to amend. The submission must be recorded again before closing.
- A supplement for that month cannot be locked while the main payroll is open for editing.
- Payslips from November 2026 and earlier stay read-only. Those records do not show which claims and shifts they paid, so unlocking them could pay the same item twice. Corrections there still use a supplement.

## Using this for December

1. Open December and choose **Unlock for editing**.
2. Leave the 7 paid staff locked unless a figure is wrong.
3. Review the remaining staff, lock again and record their payments.

I will not unlock, change or pay anything in the real December payroll myself.

## Checks before I finish

- Test on temporary records, then undo them: unlock unpaid and paid staff, both payment choices, same/higher/lower pay, adding left-out staff, and locking again. Confirm that exactly one payslip remains for the month and that it shows no difference.
- Confirm that no claim, shift, encashment or leave recovery is paid twice, and that staff who stay locked do not change by a cent.
- Confirm that people without payroll access cannot unlock, and that staff see only their own paid payslips.
- Check month order, filters, yearly totals and both types of payslip using the real saved record formats.
- Check Payroll and Payslips at desktop and phone size with sample data. I cannot sign in as you, so your first unlock will be the first real use.

## Technical details

- **Database:**
  - Add `payroll_payment_entries` (run, employee, payment/top-up/repayment/cancelled, amount, date, reference, reason, actor), readable by payroll administrators and written only by guarded functions. It holds payment facts, not copies of old payslips.
  - Add `payroll_unlock_run(run, employees, payment choice, reason)` with `_payroll_guard`, a row lock on the run, and `security_audit_log` entries.
  - It saves the retained payment entry, releases `payroll_source_allocations`, clears `claims.paid_in_payroll_month` and the encashment payroll month, removes the live record and review, and returns the run to `draft`.
  - Grant execute on both the public wrapper and the internal function to `authenticated`, and extend `payroll_permissions.sql` to cover them.
- **Confirming:** `payroll_confirm_run` adds only employees without a live record in the run, refuses unreviewed unlocked staff, and carries forward retained payments. `payroll_run_action` gains top-up and repayment entries. The record ID stays run plus employee, so locking again leaves one payslip per employee per run.
- **Page data:** `preparePayrollRun` returns frozen rows for employees with a live record and calculated rows for the rest. Locking becomes per employee in `PayrollRunWorkspace.tsx`, replacing the run-wide `draft` check.
- **Payslips:** one shared module normalises months ("2026-12", "December 2026", "12" plus year), sorts, classifies status and picks the matching working copy. `Payslips.tsx`, `PayslipManagementContent.tsx`, `PayslipManagement.tsx`, `ViewPayslipDialog.tsx` and `EmployeePayrollHistory.tsx` all use it with one PDF builder.
- **Access:** the staff read policy on `payroll_records` changes to own records with `salary_paid`; administrator access is unchanged.
- **Tests:** add a rollback SQL suite for unlocking and unit tests for month handling and payment differences, and rerun the existing payroll suites. Update the `/payroll` rule in `AGENTS.md`, which currently says corrections use supplements only.
