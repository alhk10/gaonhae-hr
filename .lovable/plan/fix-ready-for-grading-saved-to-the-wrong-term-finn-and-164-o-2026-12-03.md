# Fix: Ready for grading saved to the wrong term (Finn and 164 others)

## What happened
- Finn's tick was saved against **2027 Term 4**, not **Term 4 2026**.
- /hello looks at today's term (Term 4 2026), finds no tick there, so no grading popup.
- Cause: the Students list treats the term with the latest start date as "current". Once 2027 terms were added, that became 2027 Term 4 for Singapore branches.
- Same cause makes Finn show the red "No Term Invoice" badge even though his Term 4 2026 fees are invoiced.
- 169 grading records (165 ticked ready) are currently attached to 2027 Term 4.

## Changes
1. Change how "current term" is picked in the Students list, student profile and payment summary: the term that contains today; if none (holiday gap), the most recent term that has started; only if none, the next upcoming one.
2. Move the 169 records from 2027 Term 4 to each branch's current term (Term 4 2026), keeping ticks and fee exceptions. Where a student already has a record on the current term, merge (keep the tick) instead of creating a duplicate.
3. Check Finn: /hello shows the grading popup, and the badge reflects his real Term 4 2026 invoice.

## Technical details
- Update `get_public_student_directory`, `get_public_student_profile`, `get_access_student_payment_summary` `current_terms` CTE: order by (today between start/end) desc, (start_date <= today) desc, start_date desc for started terms.
- Data fix in the same migration: update `grading_registrations.term_id` for rows on future terms to the branch's current term; resolve conflicts with existing rows.
- Add AGENTS.md rule: "current term" = term containing today, never latest start date.
