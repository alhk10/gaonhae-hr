# Fix: Progress Card PDF "Paid Date / Amount" stays blank

## What I found
- Freya's record is now correct: Foundation 2 >> Foundation 3, Video Testing slot on 16/12/2026, linked to her paid and verified invoice INV-202611-0461 (S$49.05, 29/11/2026).
- The PDF still shows "—" because of how it matches a grading date to the term. The grading slot says "2026, Term 4", but Carpe Diem Stradia's term calendar has no term number saved, only dates (2026 Term 4). The PDF compares term numbers, finds nothing, and never checks the dates instead.
- So this affects every student at a branch whose term calendar has no term number, not just Freya. That explains why the whole Carpe Diem Stradia list shows "—".

## Fix
1. Change the Progress Card report so a grading slot counts toward a term when **either** the year and term number match, **or** the grading date falls between that term's start and end dates.
2. Download Carpe Diem Stradia's Progress Card PDF again and confirm Freya shows 29/11/2026 and S$49.05, and that the others who paid also show their dates.

## Technical details
- In `access_progress_report`, replace the slot/term join condition with:
  `(gs.grading_year = tc.year AND gs.grading_term = tc.term_number) OR gs.grading_date BETWEEN tc.start_date AND tc.end_date`.
- No data changes needed.
