# Move a grading entry to a hidden Double Promotion slot

## What is wrong

In the grading list's edit window, the Slot list for 19/12/2026 shows only "Black Tip > 1st Poom" and "1st Poom > 2nd Poom". The "Double Promotion Slot" on that day (Bukit Merah, 12:10) exists, but it is a hidden slot, and the edit window leaves hidden slots out of its list. So HOANG ANH NGUYEN (Yellow, Double Testing, currently in the 20/12/2026 double promotion slot at Balmoral) cannot be moved there.

The same list is used by the small "Update slot" window and by Mass edit, so they have the same gap.

## What will change

1. Staff slot lists include hidden slots
   - The Slot list in the edit window, the "Update slot" window and Mass edit will also show hidden slots for the chosen date (double promotion and video grading).
   - Hidden slots are listed after the normal ones and marked, e.g. "Double Promotion Slot · 12:10 · Bukit Merah (hidden)", so they are not picked by mistake.
   - Families on /hello still never see hidden slots.

2. Moving a Double Testing entry to another day behaves sensibly
   - When staff pick a slot on a different day, the entry's remembered "original slot" from the old day is cleared. Today it would stay pointing at 20/12/2026, so removing the Double Testing remark later would silently send the student back to the old date.
   - After such a move, removing the Double Testing remark leaves the student in place and staff choose a normal slot.

3. Hoang's entry
   - No data is changed by me. After the fix, staff open the entry, keep the date 19/12/2026, choose "Double Promotion Slot" and save. His fee, Yellow → Green Tip line and ready tick stay as they are.

## Checks

- Trial run (undone afterwards): move Hoang's entry to the 19/12/2026 double promotion slot, confirm slot, remark and fee link, and that clearing the remark does not jump back to 20/12/2026.
- On screen with a staff password: open Hoang's entry, pick 19/12/2026, confirm "Double Promotion Slot" is listed and marked hidden; cancel without saving.
- Confirm /hello slot choices are unchanged.

## Technical details

- `get_public_grading_slots_by_date` filters `NOT is_hidden`; it is only called from `PublicGradingList.tsx` (three places). Add a new function `get_staff_grading_slots_by_date(p_date)` returning the same columns plus `is_hidden`, `slot_kind`, without the hidden filter (cancelled still excluded), ordered visible first; leave the existing function untouched.
- `getPublicGradingSlotsByDate` in `gradingPaymentSubmissionService.ts` calls the new function; the three Select lists render the "(hidden)" label with time and branch.
- `admin_update_grading_registration_slot` and `admin_update_grading_submission_slot`: when the new slot's date differs from the remembered original slot's date, set `original_grading_slot_id` / `original_resolved_slot_id` to NULL.
- One AGENTS.md line for the staff slot list rule.
