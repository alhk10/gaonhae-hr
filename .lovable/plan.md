# Manual search and merge for students, with a complete merge

## What staff will see

The Merge Students window on /access Students gets two tabs.

**Scan** – as today (same name, mobile, email, birth date + name), plus a new tick box **Similar name**. It lists records whose names are nearly the same (DYLAN LEE / DYLLAN LEE, or the two names swapped) even when the birth date differs, and says why, e.g. "Similar name, same birth date" or "Similar name, birth date one digit apart".

**Search & pick** (new)
1. A search box finds students by name, student number, mobile or email. It tolerates spelling mistakes and names typed in either order. A birth date can be typed too but never has to match.
2. Each result shows name, student number, birth date, belt, branch, status, last activity and counts, with a tick box. Ticked students stay in a "Selected" list while staff search again, so two records spelled quite differently can be collected one after the other.
3. With two or more selected, staff choose which record to **keep**.
4. Where the records disagree, staff choose the correct **name, birth date, belt, branch, mobile and email**. Today the kept record's name and birth date always win, so a misspelling or wrong date can survive. The belt defaults to the latest passed grading across all the records.
5. **What will be combined** – a summary before sending: invoices and payments, grading registrations and results, lessons and attendance, credits, certificates, memberships, progress cards, extra branches, and anything that overlaps (see below).
6. A warning shows when the records look like different people (different birth dates and different mobile and email). Staff can still send it.
7. **Request merge** sends it for approval, as today.

**Approval** – the superadmin dashboard and the /access Summary card show the records side by side, the chosen values highlighted, the "what will be combined" summary and the warnings. After approval the card lists what was actually moved.

## Everything moves to the kept record

Already moved today: invoices (with their payments and lines), lesson entitlements, lessons and attendance, grading registrations and history, credits, emergency contacts, medical notes, update and withdrawal requests, branch chats, change history, sign-in, notifications, documents, and the matched student on grading, competition, seminar, uniform and /hello submissions.

Not moved today – confirmed by checking the saved records – and added by this plan:
- **Deleted with the removed record:** extra branches (multi-branch students), Poom/Dan certificates, progress cards, remembered bank payers.
- **Left pointing at a record that no longer exists:** annual memberships, Perth competition entries, grading fee-override history, discount-override history, payment-matching history and staff matching choices.
- **Link lost:** SMS threads and outgoing SMS.

## Overlaps: nothing with a result or a payment is thrown away

- **Grading in the same term or slot.** Today, when both records are registered for the same term or the same grading slot, the removed record's registration is deleted together with its result. New rule: the two are combined into one registration. Results, scores, the linked payment and invoice line are kept from whichever record has them. If both have a result, both stay in the grading history under the one registration. If both were paid, the merge still goes through and the second payment is flagged as a duplicate grading payment for staff to convert to credit, following the existing rule.
- **Class fees for the same term.** Both invoices move across unchanged. The summary warns that the term is paid twice so staff can refund to credit afterwards; the merge never cancels or changes an invoice amount.
- **Membership for the same year.** One membership per student per year stays: the paid one, or the higher tier if both are paid. The other invoice still moves and is flagged in the summary.
- **Lessons on the same date and class.** One booking is kept (attended beats booked) and the lesson charged for the other is returned, as today.
- **Progress card for the same term, medical note, sign-in.** The most recently updated one is kept; the other is recorded in the merge history.
- **Different branches.** The chosen branch becomes home and invoices follow it; the other branch is added as an extra branch if it has lessons left in the current term.

After the merge the kept record's term-paid status, lesson balance, Poom/Dan stage, last Dan conversion date and membership status are recalculated from the combined records.

## Rules that stay the same
- Nothing is merged until a superadmin (or the all-branch password) approves.
- A record already waiting in another merge request cannot be requested again.
- Names saved in capitals; dates shown as DD/MM/YYYY.

## Build order
1. Database: search, similar-name scan, the "what will be combined" preview, field choices on the request, the complete merge with overlap rules.
2. Merge Students window: Search & pick tab, Similar name tick box, field choices, summary and warnings.
3. Approval cards on the superadmin dashboard and /access Summary.
4. Trial runs that are rolled back: a misspelled pair, a wrong-birth-date pair, three records, both graded in the same term (one passed, one paid only), both with a membership, certificates and extra branches, both paid the same term. Then an on-screen walk-through of search, pick and request without approving real records.

## Technical details
- `pg_trgm` 1.6 is installed. New `access_student_merge_search(p_password, p_query, p_dob)`: SECURITY DEFINER, gated by `_access_scope`; ranks by `greatest(similarity, word_similarity)` on the normalised full name in both word orders plus exact student number, last 8 phone digits and email; DOB adds rank, never filters; limit 30; all branches.
- `public_find_duplicate_students`: criteria key `similar_name` (similarity ≥ 0.6, not identical) with detail `same_dob` / `dob_near` / `same_contact`. Nine such same-birth-date pairs exist today that the scan cannot show.
- New `access_student_merge_preview(p_password, p_keep_id, p_drop_ids)` returns per-table counts and the overlap list; the same helper is called inside approve so preview and result agree.
- `public_request_student_merge`: snapshot gains `source`, `overrides` (`first_name`, `last_name`, `date_of_birth`, `current_belt`, `branch_id`, `phone`, `email`), `preview`, `warnings`. Each override must equal that field on one of the selected records.
- `approve_student_merge_request` rewritten around a `_merge_students(keep, drops, overrides, actor)` helper:
  - Grading: replace the current `DELETE FROM grading_registrations … (same slot OR same term)` with a combine step. Unique keys `(grading_slot_id, student_id)` and `(student_id, term_id)` mean only one row can remain, so: pick the survivor (has result > verified payment > kept record's), copy missing result/score/payment/invoice-line/`fee_override` fields onto it, re-point `student_grading_history.grading_registration_id` (unique `(grading_registration_id, belt_from)`; identical step rows collapse), `grading_payment_submissions`, `grading_deletion_requests` and `grading_override_log`, then delete the emptied row. Run with the `grading_reg_sync_history` trigger in mind so history is not rewritten.
  - Re-point with delete-on-conflict first: `student_branches` (PK student+branch), `student_progress_cards` (student+term), `bank_payer_aliases` (payer+student), `student_memberships` (student+year, then `_membership_sync`).
  - Plain re-point: `student_certificates`, `sms_threads`, `sms_outbound`, `perth_event_registrations.student_id` (text), `grading_override_log`, `invoice_discount_override_log`, `submission_match_events` (both columns), `submission_match_overrides` (both columns; drop a row that would block the kept record from itself or collide on the identity index).
  - Apply overrides after the existing coalesce fill; keep a replaced mobile/email in the alternate contacts; log old and new values and the full counts in `student_change_logs` and `merge_result`.
  - A final guard raises an error, cancelling the whole merge, if any table in the list above (or any foreign key to `students`) still references a removed id, so a future table cannot be silently missed.
- `access_merge_decide` unchanged (calls the same approve function).
- Frontend: `MergeStudentsDialog.tsx` split into scan and manual panels sharing one record table; `studentDirectoryService.ts` gets `searchStudentsForMerge` and `previewStudentMerge` (names read as reads by `accessAutoRefresh`; verify with `isSupabaseWrite`); `StudentMergeApprovals.tsx` and the /access Summary merge card show overrides, preview, warnings and result. Student list and open previews refresh after approval.
- Tests: `supabase/tests/student_merge.sql` (rolled back) covering each overlap rule; unit test for the field-difference helper.
- AGENTS.md: student merges go only through `_merge_students`, which must re-point every student-linked table, combine overlapping gradings instead of deleting them, and apply only staff-chosen values taken from the merged records.

## Optional ideas (not included unless you want them)
- The scan and the merge request can currently be called without a staff password; they could be put behind the /access password like the new search and preview.
- A "Merge with…" shortcut on each student row that opens Search & pick with that student already selected.
