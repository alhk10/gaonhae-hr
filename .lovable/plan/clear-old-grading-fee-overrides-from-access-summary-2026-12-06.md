# Clear old grading fee overrides from /access Summary

## Why they still show
- All 87 "new" entries are saved against **2027 Term 4**. They were logged during the earlier current-term bug (when ticking Ready saved to the future term). The grading records were moved back to Term 4 2026, but these log entries were not.
- Earlier, "Mark seen" was hidden for Hp97533488, so there is no way for that password to clear them — they stay "new" forever.

## Changes
1. Move the 171 override log entries from 2027 Term 4 to Term 4 2026, so they show the correct term.
2. Mark the 87 bug-period entries as seen (they are historical, already reviewed via the moved registrations). Duplicates for the same student and term (e.g. Finn Lai shown twice) collapse to the newest one.
3. Summary for Hp97533488 shows only overrides from the last 14 days; older ones are hidden automatically, so the list doesn't pile up without a Mark seen button. Superadmin dashboard keeps the full list with Mark seen.

## Technical details
- Data update on `grading_override_log` (term_id remap, seen_at/seen_by='system cleanup').
- `GradingOverridesList.tsx`: in access mode, filter `created_at >= now() - 14 days` and dedupe by student+term (newest kept); badge counts filtered rows.
