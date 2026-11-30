# Fix: /hello grading payments not linked to grading records (Freya Tan)

## What I found
- FREYA YAN YU TAN (Carpe Diem Stradia) **did pay**: INV-202611-0461, "Foundation 2 >> Foundation 3", S$49.05, verified on 29/11/2026, for the Video Testing slot on 16/12/2026.
- Her Term 4 grading record (ticked Ready from Attendance) was never connected to that invoice: it has no grading slot and no paid invoice line, and still says Foundation 2 >> Foundation 2.
- The Progress Card PDF only shows "Paid Date / Amount" when the grading record is connected to a paid invoice, so it shows "—".
- This is not just Freya: every recent grading payment made through /hello (40+ invoices since 24/11, e.g. INV-202611-0471, 0465, 0462, 0460...) is unconnected. Staff-made invoices connect correctly because that linking happens only in the staff invoice screen.

## Fix
1. **Automatic linking for /hello grading payments** – when a /hello grading invoice line is saved, the database connects it to the student's grading record for that term (reusing the existing Ready row if there is one, otherwise creating one), setting the slot, the paid line and the belts from the fee name ("Foundation 2 >> Foundation 3").
2. **Repair existing payments** – run the same linking once for all past /hello grading invoices that are unconnected, including Freya's. Existing results, Ready ticks, scorecards and overrides are kept; one grading per student per term rule is respected (if a student already has a different paid grading that term, it is listed for you rather than overwritten).
3. **Check** – regenerate Carpe Diem Stradia's Progress Card PDF and confirm Freya shows 29/11/2026 / S$49.05, and that she appears under the 16/12/2026 slot in Grading.

## Technical details
- New AFTER INSERT/UPDATE trigger on `invoice_items` for lines with `metadata->>'grading_slot_id'` (source `public_hello_chat`): find `grading_registrations` by `invoice_item_id`, else by student + slot term (`term_calendars` via slot year/term), else insert; set `grading_slot_id`, `invoice_item_id`, `current_belt`/`target_belt` from `_grading_effective_belts`, `branch_id`.
- Backfill via the same function over existing unlinked lines; report conflicts (registration already linked to another paid item).
- No change to `access_progress_report` needed once links exist.
