# Term weeks start on the term's first day

## Cause (confirmed)
The week strip always starts weeks on a Monday. 2027 Term 1 starts Saturday 02/01/2027, so Week 1 shows 28/12/2026 and the dates run 28/12/2026 – 21/03/2027 (Dec–Mar) instead of the real term dates.

## What changes
- Week 1 begins on the term's start date, and each week runs 7 days from there. 2027 Term 1 becomes Wk 1 02/01, Wk 2 09/01 … Wk 12 20/03, ending on the term end date (25/03/2027).
- "Paying for" and the invoice "Covers" range show the corrected dates and months (Jan–Mar).
- Applies everywhere the week strip appears: /hello school fees, Create/Edit Invoice, Pay School Fees and invoice PDFs, and the paid/unpaid status that uses the weeks.
- Terms that start on a Monday (most 2026 terms) look exactly the same as now.
- A week is skipped only when a term break covers all of it, as now.
- The Lesson Plan tab uses the same term-start weeks so week numbers match.

## Existing invoices
Class lines already saved for 2027 terms with the old Monday dates get their covered dates recalculated (same week numbers, new dates). Amounts are not changed.

## Technical details
- Rewrite `_term_teaching_weeks` to generate weeks from `term_calendars.start_date` (`start + 7n`), `wend = least(wstart+6, end_date)`, break skip when a break overlaps the whole week; keep `total_weeks` cap.
- Mirror in `src/utils/lessonPlanWeeks.ts` (anchor on start date instead of `mondayOf`); update its tests and `coverageWeeks` tests.
- Migration backfills `invoice_items.metadata.coverage_start/end` for lines whose term starts on a non-Monday, re-deriving from `coverage_weeks` via `_coverage_for`.
- Check 2027 Term 1 Bukit Merah strip via `term_week_strip`.
