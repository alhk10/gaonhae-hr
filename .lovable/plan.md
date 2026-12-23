# Record five older claims as already paid

## Confirmed position
The owner confirmed that all five claims were approved and paid. A live check shows they still have no paid-month marker:

| Employee | Claim IDs | Amount |
| --- | --- | --- |
| KIM HASUNG | 9, 13, 14, 15 | S$146.71 |
| SEOKJUN KANG | 118 | S$26.60 |
| Total | Five claims | S$173.31 |

## Change
1. Mark only these five claims as already reimbursed so they cannot be included for payment again.
2. Preserve their amounts, approval status and existing payroll records. Do not create another payment.
3. Use each claim’s recorded submission month for the existing paid-month marker, consistent with the October/November cleanup. This is a reimbursement exclusion marker, not a verified actual payment date; actual dates were not supplied.
4. Recheck all five markers and verify the payroll calculation excludes them. Update the outstanding-work list accordingly.

## Technical details
Update `claims.paid_in_payroll_month` only for IDs 9, 13, 14, 15 and 118 where the marker remains empty and the approval status is approved (case-insensitive). Use the same month derivation as the previous cleanup. Confirm the exact affected rows and sum after the update, and exercise the payroll claim exclusion rule.

## Scope
No salary, leave, CPF, claim amounts or historical payroll figures change. This plan records reimbursement already made; it does not send money.
