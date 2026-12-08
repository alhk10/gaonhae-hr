# Add "Student credit" to the payment method list on Create Invoice

## What changes
- In Create Invoice → Record payment now → Method, add a **Student credit** option that shows the amount, e.g. "Student credit (S$45.00 available)".
- The option only appears when the selected student has credit above zero. It also shows when there is no credit for a student with none (hidden).
- Choosing it:
  - sets Amount to the smaller of the available credit and the invoice total (staff can lower it, not exceed it);
  - removes the proof-of-payment requirement and hides the upload box;
  - shows "Credit after payment: S$…" under the field.
- On save, the chosen credit amount is applied to the new invoice from the student's credit balance; any remaining balance stays unpaid.
- If another method (PayNow, Bank Transfer, Cash) is chosen, behaviour stays exactly as today.
- The credit amount refreshes when the student changes, and the option is cleared if the new student has no credit.

## Check
- Preview: student with credit sees the option with the right amount; student without credit doesn't. Pick credit, confirm amount cap and that no proof is asked. Don't save.

## Technical details
- `src/components/sales/InvoiceDialog.tsx`: load the student's credit balance in create mode (catalog `credit_balance` in access mode, `getStudentCreditBalance` otherwise); extend `payMethod` with `'credit'`; append the option to the Method select only when balance > 0.004; cap with `creditPayCap`.
- On create with `payMethod === 'credit'`: pass `credit_to_apply = amount` and skip the separate payment record (access path), or call the existing `applyCredit` + credit payment (signed-in path) with the chosen amount instead of the automatic full-balance amount.
- No database changes.
