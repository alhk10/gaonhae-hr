# Manual search and merge for students

## What staff will see

The Merge Students window on /access Students gets two tabs.

**Scan** – as today (same name, mobile, email, birth date + name), plus one new tick box: **Similar name**. It lists pairs whose names are nearly the same (for example DYLAN LEE / DYLLAN LEE, or the two names swapped) even when the birth date differs. Each group shows why it was suggested, e.g. "Similar name, same birth date" or "Similar name, birth date 1 digit apart".

**Search & pick** (new)
1. A search box finds students by name, student number, mobile or email. It tolerates spelling mistakes and names typed in either order; a birth date can be typed too, but is never required to match.
2. Results show name, student number, birth date, belt, branch, status, last activity and the invoice / attendance / grading counts, with a tick box on each row. Ticked students stay in a "Selected" list while staff search again, so two records with quite different spellings can be collected one after the other.
3. With two or more selected, staff choose which record to **keep**.
4. Where the selected records disagree, staff choose which value is correct: **name**, **birth date**, **belt**, **branch**, **mobile**, **email**. The default is the kept record's value. Today the kept record's name and birth date always win, which would keep the misspelling or wrong date if the wrong record is chosen.
5. A warning appears before sending when the records look like different people (different birth dates and different mobile and email), or when both have a paid invoice for the same term or both hold a membership for the same year. Staff can still send it.
6. **Request merge** sends it for approval, exactly like today.

**Approval** – the superadmin dashboard and the /access Summary approval card show the records side by side with the chosen name / birth date / other values highlighted, the reason (found by scan or picked by hand), and the warnings. Approving applies the chosen values to the kept record.

## Rules that stay the same
- Nothing is merged until a superadmin (or the all-branch password) approves.
- Names are saved in capitals; dates show as DD/MM/YYYY.
- A record already waiting in another merge request cannot be requested again.

## Gaps found in the current merge that this plan closes
A merge today moves invoices, lessons, gradings, credits and so on, but these records linked to the removed student are deleted with it instead of being moved:
- extra branches (multi-branch students)
- Poom/Dan certificates
- progress cards
- remembered bank payers (used to match bank transfers)

SMS threads lose their student link. The plan moves all of these to the kept record (dropping an exact duplicate where the kept record already has one). Annual memberships, /hello membership and early-payment snapshots, and student photos will be checked in the first step and moved the same way if they are tied to the removed record.

## Build order
1. Check the remaining student-linked records (memberships, snapshots, photos, trial requests) against real data and list which need moving.
2. Database: search function, similar-name scan, field choices on the request, complete merge.
3. Merge Students window: Search & pick tab, Similar name tick box, field choices, warnings.
4. Approval cards on the superadmin dashboard and /access Summary: show field choices and warnings.
5. Tests and trial runs that are rolled back: a misspelled pair, a wrong-birth-date pair, a three-record merge, a pair with certificates, extra branches and a membership; then an on-screen walk-through of search, pick and request (no approval of real records).

## Technical details
- `pg_trgm` 1.6 is already installed. New `access_student_merge_search(p_password, p_query, p_dob)`: SECURITY DEFINER, gated by `_access_scope`; ranks by `greatest(similarity, word_similarity)` on the normalised full name in both word orders, plus exact matches on student number, last 8 phone digits and email; a DOB adds rank but never filters. Limit 30. Returns the same columns as `public_find_duplicate_students`. Search is all branches, since duplicates are often across branches (as in the screenshot).
- `public_find_duplicate_students`: add criteria key `similar_name` – pairs with name similarity ≥ 0.6 that are not identical, with reason detail (`same_dob`, `dob_near` = day/month swapped or one digit different, `same_contact`). A check today found 9 same-birth-date pairs with similar but not identical names that the current scan cannot show.
- `public_request_student_merge`: `p_snapshot` gains `source` (`scan` | `manual`), `overrides` (`first_name`, `last_name`, `date_of_birth`, `current_belt`, `branch_id`, `phone`, `email`) and `warnings`. Overrides are validated: each value must equal that field on one of the selected records, so a request cannot introduce new data.
- `approve_student_merge_request`: apply `snapshot.overrides` after the existing coalesce fill; keep a replaced phone/email in the alternate contacts; log old and new values in `student_change_logs`. Before deleting the dropped rows, re-point `student_branches`, `student_certificates`, `student_progress_cards`, `bank_payer_aliases`, `sms_threads`, `sms_outbound` (delete-on-conflict first where a unique key exists), plus whatever step 1 confirms. When branch changes, the existing `student_branches` trigger moves invoices home.
- `access_merge_decide` unchanged (calls the same approve function).
- Frontend: `MergeStudentsDialog.tsx` split into scan and manual panels sharing one record table; `studentDirectoryService.ts` gets `searchStudentsForMerge`; `StudentMergeApprovals.tsx` and the /access Summary merge card render overrides and warnings. Query name contains "search" so `accessAutoRefresh` treats it as a read; verify with `isSupabaseWrite`.
- Tests: `supabase/tests/student_merge_manual.sql` (rolled back) and a small unit test for the field-difference helper.
- AGENTS.md: one rule – student merges move every student-linked table and apply only staff-chosen field values taken from the merged records.

## Optional ideas (not in this plan unless you want them)
- The scan and the merge request can currently be called without a staff password. They could be put behind the /access password like the new search.
- A "Merge with…" shortcut on each student row that opens Search & pick with that student already selected.
