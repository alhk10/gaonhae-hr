# Save the payroll confirmation list

## What went wrong
- **Confirm employee** only ticks a person on the open page. Nothing is stored until **Confirm payroll & lock figures** is pressed.
- Reloading the page, pressing **Open payroll** again, or using another device sets the list back to 0 of 28.
- Changing any one employee also clears everyone's tick. Nine December salary and working-week settings were saved tonight between 22:54 and 23:14. Each save would have cleared any ticks made before it.
- December payroll is still a draft with no employee figures locked and no payment recorded. The nine settings are saved. The earlier ticks were never stored, so they cannot be recovered.

## What will change
1. **Confirm employee saves straight away.** The tick stays after a reload, after logging out, and on another device or for another payroll administrator.
2. **Only the changed employee needs another look.** If someone's pay, leave, claims, attendance, CPF or bank details change after you confirm them, only that person goes back to review, marked "Changed since confirmed". Everyone else stays confirmed.
3. **The confirmation list shows who confirmed each employee and when.** The count and bank total come from the saved ticks.
4. **Remove confirmation** on the employee card undoes a tick made by mistake. This is needed because reloading will no longer clear it.
5. **If a save fails, the card stays open and shows the reason.** It will not move to the next employee as if it had worked.
6. **Locking stays a separate step.** Confirm payroll & lock figures still rechecks every amount, and accepts only employees whose saved confirmation matches their current figures.

No pay calculation, salary, leave, claim or attendance record changes.

## What you will need to do afterwards
- Confirm each December employee once more. From then on, the ticks stay.
- Four full-time staff cannot be confirmed yet, because their December working week and leave check are not saved: HENG WAI ALAN LEE, SULIS SETIOWATI, ISAAC WONG and MUHAMMAD FIRDAUS BIN MUHAMMAD ABDULLAH TEO. SULIS SETIOWATI also has no monthly salary.

## Checks before finishing
- Confirm, reload and reopen: the ticks remain.
- Change one employee: only that tick clears. Saving the same settings without changing anything clears nothing.
- An out-of-date confirmation cannot be locked. A confirmed or closed payroll cannot be re-ticked.
- A signed-in payroll administrator can save and remove ticks. Other signed-in people and signed-out visitors are refused.
- Temporary records only, removed afterwards. Existing payroll checks are run again, and the page is checked at desktop and phone size with simulated data. The real signed-in page cannot be opened from here.

## Technical details
- New table `payroll_run_reviews` (`run_id`, `employee_id`, `fingerprint`, `reviewed_by`, `reviewed_at`; primary key `run_id, employee_id`). RLS: read for payroll administrators only, no direct writes.
- New `payroll_save_review` RPC, guarded by `_payroll_guard`: draft runs only, locks the run row, saves or removes one review. Grant `EXECUTE` to `authenticated` only, on both the wrapper and its internal function, and extend `payroll_permissions.sql`.
- `preparePayrollRun` returns a fingerprint for each employee and the saved reviews. The fingerprint is a stable hash of that person's prepared figures, sources, leave, claims, work slots, errors, warnings and bank/CPF identity fields. It excludes `updated_at` and similar timestamps.
- The save recalculates the employee on the server and refuses employees with errors or a fingerprint that differs from what was on screen.
- `confirmPayrollRun` requires a matching review for every selected employee. `payroll_confirm_run` also requires a review row, and keeps its existing whole-run fingerprint, lock and total checks.
- In `PayrollRunWorkspace.tsx`, replace the `confirmed` page state and its clearing effect with the saved reviews. Update the cached run after each save so moving between cards does not wait for a full reload.
- Update `PayrollRunWorkspace.test.tsx` and add a rollback SQL test for save, change, remove, lock and refusals.
- The page change needs publishing before it works on gaonhae.app.

## Optional ideas
- Ask for confirmation before locking when some employees are still unreviewed, listing who would be left for a supplement.
