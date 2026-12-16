# Term 3 grading payments shown under Term 4, and current belt in the PDF list

## What I found

All five students are at Carpe Diem Stradia and paid for the grading held on 08/10/2026. That grading is saved as the 2026 Term 3 grading, but its date falls inside Term 4 (30/09 – 16/12/2026).

| Student | Invoice | Paid | Belt now | Term 4 grading payment |
|---|---|---|---|---|
| XINYI TAN | INV-2026-00521 | S$147.15 | White | None |
| KADEN HAO EN KOH | INV-2026-00522 | S$147.15 | White | None |
| ARRISSA SHI EN TAN | INV-2026-00527 | S$98.10 | White | None |
| KAI ZHI ACEDEN ONG | INV-202610-0178 | S$49.05 | Foundation 2 | None |
| HAILEY UTHESIA WILLISTON | INV-202610-0176 | S$49.05 | Foundation 3 | None |

Three separate problems cause what you see:

1. **The PDF list uses a different rule from the Attendance page.** The Attendance page checks which term the grading itself belongs to, so it correctly shows these five as not paid for Term 4. The PDF only checks whether the grading date falls inside the term, so the 08/10 payments appear under Term 4.
2. **The problem is wider than five students.** 13 Carpe Diem students are affected in the Term 4 PDF. The five above show a payment they did not make for Term 4. Eight more (FELIX LIM, JUN YU ASHLEY LEONG, KHO TING (COCO) KUO, KYAN CHENG JUN LOY, LANA FARHAN YUSOFF, MORWENNA ROTHWELL, SERAPH ARYAN TAN, WIN LUN ARIEL CHANG) did pay for Term 4, but the PDF adds their Term 3 payment on top, so the amount is too high (for example S$98.10 instead of S$49.05). No other branch is affected.
3. **Xinyi, Kaden and Arrissa are stuck.** Their Term 3 grading entry is wrongly labelled Term 4. Because a student can have only one grading entry per term, ticking "Ready for grading" for Term 4 does nothing for them, which is why their tick box stays empty in your screenshot. Carpe Diem's two terms have no term number saved, and the step that labels a grading entry falls back to the grading date when the number is missing; this is the likely cause and will be confirmed first.

Not changed, for your attention: HAILEY also paid Foundation 3 >> White (INV-202610-0177) and ACEDEN also paid Foundation 2 >> Foundation 3 and Foundation 3 >> White (INV-202610-0180, INV-202610-0179) on 24/10/2026. These three payments have no grading entry or result, and their belts did not move up for them.

## What will change

1. **PDF list paid column** follows the same rule as the Attendance page: a payment counts only for the term its grading belongs to. Term 3 payments disappear from the Term 4 list and the eight inflated amounts become correct.
2. **Current belt after the name** in the PDF summary list, for example "XINYI TAN · White", using the student's belt today ("No belt" when none).
3. **Correct the three wrongly labelled entries** (Xinyi, Kaden, Arrissa) to Term 3. Results, invoices and belts stay as they are. Staff can then tick Ready for grading for Term 4.
4. **Stop it happening again**: save the term number for the five terms that lack one (Carpe Diem Term 3 and 4, Floreat, Greenwood and Yokine Term 4) and fill it automatically from the term name when a term is saved without it.

## Checks

- Term 4 PDF for Carpe Diem: the five students show "—" under Paid; the eight others show only their Term 4 amount; the remaining rows are unchanged.
- Term 3 PDF for Carpe Diem shows the 08/10 payments.
- PDF paid column agrees with the Attendance "Grading paid" badge for every active student in every branch.
- Ticking and unticking Ready for grading works for Xinyi, Kaden and Arrissa (tested without saving).
- Belt text fits on desktop and long names still wrap.

## Technical details

- `access_progress_report`: replace the payment lookup's term match with the `_grading_ready_state` rule (registration term equals the selected term and the slot's year/term matches the term name, date range only when either side lacks a year/term; registrations without a term stamp resolve by the slot's year/term, then date). Add `current_belt` (`students.current_belt`) to each row.
- `src/services/progressCardService.ts`: add `current_belt` to `ProgressReportRow`. `src/utils/progressCardPdf.ts`: append it to the Name cell of the summary table only; report cards keep their belt snapshot.
- Data fix via `supabase--run_sql`: set `term_id` to Carpe Diem "2026 Term 3" on registrations `6e7fd6f9…`, `fce6f895…`, `d36b6078…` (no Term 3 entry exists for these students, so the unique student/term index is safe). Confirm `_grading_reg_sync_history` leaves their history rows unchanged.
- Before step 4, list every function reading `term_calendars.term_number` (found so far: `_grading_slot_term`, `access_grading_term_status`, `access_progress_report`, `get_submission_deletion_request_context`) and confirm the backfill changes no price, discount or coverage result; then backfill from the name and add a before-insert/update trigger filling a missing number.
- Add `supabase/tests/progress_report_grading_term.sql` (rollback only) covering a Term 3 grading dated inside Term 4.
