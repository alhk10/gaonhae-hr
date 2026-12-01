# Lesson Plan weeks skip mid-term breaks

Morley Term 4 2026 runs 21/09–11/12/2026 with a break 05/10–16/10, so it has 10 teaching weeks, but the Lesson Plan tab counts 12 calendar weeks (Week 12 shown in the screenshot).

## Change
- Weeks that fall inside a term break are skipped, so Week 1–10 are only teaching weeks (Morley Term 4: Week 2 = 28/09, Week 3 = 19/10, … Week 10 = 07/12).
- A week partly in a break still counts.
- If the term has a set number of weeks (Morley terms = 10), the list never goes past it.
- Today's date inside a break opens the next teaching week.
- Same rule for every branch.

## Technical details
- `access_lesson_plans` also returns each term's `total_weeks` and its `term_breaks` (start/end).
- `termWeeks(start, end, breaks, totalWeeks)` in `src/utils/lessonPlanWeeks.ts` drops Monday weeks whose term days (Mon–Sun clipped to term dates) all fall inside a break, then caps at `total_weeks`; `weekOfDate` maps a break date to the next teaching week.
- Update the tests in `lessonPlanWeeks.test.ts` with the Morley Term 4 case (10 weeks, Week 3 starts 19/10/2026).
- Plans already saved keep their week number; check first whether any exist for terms with breaks and tell the user.
