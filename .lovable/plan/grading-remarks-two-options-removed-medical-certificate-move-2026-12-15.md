# Grading remarks: two options removed, Medical Certificate moves to the next slot

## 1. Remark list

The Remark list on the /access grading screen will offer only:

- AWOL
- Medical Certificate
- Double Testing
- Video Testing
- — (clear)

"To delete. Duplicate" and "For refund as credits" are removed from all three places the list appears: the row itself, the edit window and Mass edit.

Six existing entries already carry one of the removed remarks (YU HAN CHONG, KYSON ZHE YI SIM, EMILIA LIM and their payment submissions). They keep their remark and it stays visible on those rows, so nothing is lost, but it can no longer be chosen for anyone else. Staff can still clear it.

## 2. Medical Certificate moves the student to the next grading slot

When staff set the remark to Medical Certificate:

- If a later grading slot already exists for that student, the student is moved to it straight away and staff see "Moved to next grading slot – DD/MM/YYYY".
- If none exists yet (today the last slots are on 20/12/2026 and no 2027 slots have been created), the student stays where they are, marked "Waiting for next grading slot". As soon as staff create or open a suitable slot, the student is moved into it automatically.

"Next grading slot" means the earliest slot that is:

- on a later date than the slot missed, and not in the past
- for the student's current belt
- within the slot's age limits
- at the student's branch, or open to it
- a normal, visible, active slot (not hidden, double promotion or video slots)

If two slots on that day fit, the earlier start time is used.

What moves with the student: the paid grading fee, the remark, and the grading entry itself, so no new payment is asked for. The student sees the new date in /hello.

Undo: clearing the remark, or choosing another remark, returns the student to the slot they came from, the same way Double Testing already works. If staff later move the student by hand, the automatic move stops for that entry.

A student who already has another grading entry on a later date is not moved, to avoid two entries for the same test.

Mass edit and the edit window follow the same rule as the row list.

## 3. Existing Medical Certificate entries

Three entries from 28/06/2026 already carry this remark and have no later entry: SERENA SUHRIN MA (Green Tip), VIR SOLANKI (2nd Poom) and a payment submission for CHLOE NG (Red). These are **not** moved automatically, because they are six months old and a matching slot on 20/12/2026 exists for at least one of them. Staff can move any of them by clearing and re-selecting Medical Certificate. Tell me if you would rather they are moved too.

## Checks

- Trial runs, undone afterwards: a student with a later slot is moved and keeps the paid fee; a student with none waits and is moved when a slot is created; clearing the remark returns them; a student with a later entry is not moved; the three June entries stay put.
- On screen as staff: the Remark list shows four options in all three places, and an old "For refund as credits" row still shows its remark.
- Confirm term-fee and readiness checks still work for a moved entry.

## Technical details

- `PublicGradingList.tsx`: `REMARK_OPTIONS` reduced to four; a row whose saved remark is not in the list renders it as an extra, non-reusable item so the Select does not appear blank; toast wording for Medical Certificate.
- New `_next_grading_slot(current_slot, belt, date_of_birth, branch)` returning the earliest qualifying regular slot.
- `admin_update_grading_remark` and `admin_update_grading_submission_remark`: a `medical certificate` branch that moves to `_next_grading_slot`, remembers the original slot (`original_grading_slot_id` / `original_resolved_slot_id`), or sets a new `awaiting_next_slot` flag when none exists; other remarks and clearing reset the flag and restore the original slot as today.
- New boolean column `awaiting_next_slot` (default false) on `grading_registrations` and `grading_payment_submissions`; returned by `get_public_grading_list` for the "Waiting" label.
- Trigger on `grading_slots` (insert, or update of date, belts, ages, branches, hidden, status) that moves waiting entries which now qualify; staff slot moves clear the flag.
- Verify `_grading_reg_sync_history` and the registration's `term_id` behave correctly when the slot changes term.
- Test file under `supabase/tests/`, and one rule line in the grading-list `AGENTS.md`.
