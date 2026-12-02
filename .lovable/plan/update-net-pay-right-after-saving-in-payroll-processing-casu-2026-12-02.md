# Update Net Pay right after saving in Payroll Processing (casual staff)

## Problem
In Payroll Processing, the casual staff table does not change its amounts after you save and close the Allowances, Deductions or Slot Breakdown dialogs. Allowances are not added to Net Pay at all, and slot edits only show after a full recalculation.

## What changes
- Saving the Allowances or Deductions dialog updates that row's Allowances/Deductions total and its Net Pay straight away.
- Saving a slot edit in the Slot Breakdown dialog updates the slot pay, slot count and Net Pay for that employee; closing the dialog keeps the new numbers.
- Net Pay for casual staff = slot pay + allowances + approved claims − deductions − employee CPF, the same on screen, in the bank step and on the payslip.
- Your other manual edits for the month stay as they are.

## Technical details
- `src/pages/PayrollProcessing.tsx`
  - Casual row: compute net with allowances included (extend `casualNet` in `src/utils/payrollTotals.ts` to take allowances/deductions) and recompute CPF from the new gross instead of the cached `employee.cpfEmployee` when the row has been edited.
  - `SlotBreakdownDialog` `onUpdate`: after reloading `getSlotBookingPayForPeriod`, also patch the matching employee in payroll state (`slotBookingPay`, `grossPay`, `totalPay`, `slotBookingMetadata.totalSlots/breakdown`); run the same refresh on dialog close.
  - `downloadCasualPayslip`: pass real allowances/deductions so the payslip matches.
- Add a small test in the existing payroll totals tests for the casual net formula.
