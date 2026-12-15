# Double Testing: move to an existing slot only

## Agreed behaviour
Selecting **Double Testing** searches existing double-promotion slots in the same grading year and term, within **10 days before or after the student's original grading date**, including both boundary dates. It never creates a slot.

If a suitable slot exists, save the remark and move the entry there. Keep the paid grading fee, invoice links, result and ready status intact.

If no suitable slot exists, refuse the change and leave the previous remark and slot unchanged. Show: “No suitable double slot found in this term within 10 days of the original grading date. Choose another slot or create one separately.”

## Example: HOANG
As you described, HOANG ANH NGUYEN moved from **20/12/2026** to the existing double slot on **19/12/2026**. This illustrates the intended cross-date move: the destination is one day before the original grading date, within the ±10-day window and in the same grading term. Use an existing suitable slot rather than creating another slot on 20/12/2026.

Include this journey as an acceptance example. Before testing it, check the available eligible slots and HOANG's current record; if another eligible double slot would take priority under the selection rules below, report that conflict rather than silently changing her destination. Do not move her again merely to demonstrate the example.

## Slot selection
- Include hidden double slots; exclude cancelled or inactive slots.
- Respect the slot's belt and age restrictions and branch availability, including shared slots at another branch.
- Choose the closest date to the original grading date. Break ties by the student's branch first, then earlier date, start time and a stable identifier.
- Use the remembered original slot when the student has already been moved by a remark. Re-selecting Double Testing must not slide the ten-day window forward.
- Keep the original slot for returning when the remark is cleared or changed. Preserve Medical Certificate and Video Testing behaviour.
- Refuse cleanly if the original date or term cannot be determined; do not guess or clear the slot.

## Implementation
1. Replace the existing automatic-creation logic with a read-only selector for eligible existing double slots. The current `_double_promotion_slot` creates a same-day slot when it finds none; remove that creation path.
2. Apply the selector to both registration and payment-submission remark operations. Validate the target before changing either the remark or slot, and preserve original-slot tracking.
3. Cover row dropdowns, the edit window and Mass edit. Replace the misleading “Moved to hidden double promotion slot” message with the actual destination. Show failures clearly, including the affected students in Mass edit.
4. Sequence slot/branch changes before remark routing when staff change them together, so simultaneous saves cannot overwrite the selected double slot. Refresh affected lists after successes and partial failures.

## Verification
Add rollback-only database tests for both entry types:
- Existing same-term slot on the same day, 10 days earlier and 10 days later is eligible.
- Slots 11 days away, in another year/term, inactive, cancelled or outside belt/age/branch restrictions are excluded.
- Hidden and shared-branch slots remain eligible.
- No match leaves the remark and slot unchanged, and the slot count never increases.
- Nearest-slot choice is deterministic; repeated selection retains the original date window.
- Clearing restores the original slot; invoices, paid fees, results and ready status remain unchanged.
- Medical Certificate and Video Testing transitions keep working.
- HOANG's example: a 20/12/2026 original grading date can route to the suitable existing 19/12/2026 double slot without creating a slot, subject to the checked candidate priority. Verify using a rolled-back trial or simulated responses, leaving her real record unchanged.

Check the staff row dropdown, edit window and Mass edit on screen, including a refused change and a destination on another date. Use rolled-back trials or simulated responses rather than moving real students just for verification. Check compilation and the relevant tests.

## Scope
No automatic cleanup of existing double slots or mass movement of students. No new tables, no changes to payment amounts, and no change to who may edit grading entries.
