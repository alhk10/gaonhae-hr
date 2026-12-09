# Term breaks skip a whole Saturday-to-Friday week

## What changes
- For terms that start on a Saturday, a break skips a week only when it covers all 7 days, Saturday to Friday. A break covering only part of that week leaves the week counted.
- Terms that start on a Monday stay as they are: a break covering Monday to Friday skips the week, so Morley's 05/10–16/10 break still gives 10 weeks.
- This applies everywhere the term weeks are used: /hello school fees, invoices, Pay School Fees, PDFs, paid status and the Lesson Plan tab.
- None of the 2027 Singapore terms has a break yet, so no saved invoice dates change today.

## Technical details
- `_term_teaching_weeks`: the break check end is `LEAST(mon + CASE WHEN extract(isodow from t.s)=1 THEN 4 ELSE 6 END, t.e)`.
- Mirror this in `termWeeks` (`src/utils/lessonPlanWeeks.ts`): use 6 days when the term start is not a Monday.
- Tests: add a Saturday-term case where a Sat–Wed break keeps the week and a Sat–Fri break skips it; the Morley case stays unchanged.
