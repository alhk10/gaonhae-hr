# Fix "Mark as seen" error

## What is happening

The message on screen, "Timed out acquiring connection from connection pool", is not a fault in Mark as seen itself. The database had no free slot to take the click.

Confirmed from the live system:

- The staff Summary page loads the "students paid / unpaid" figures with one request per branch, 13 at once. Each takes 1 to 3 seconds and some are cut off at the 8 second limit.
- The monthly student count on the same page takes about 3.5 seconds on average.
- The database serves about 10 requests at a time for the app, so these alone fill it.
- On /access, every successful save, including each Mark as seen, reloads every list on the page. So one click restarts all 13 slow requests plus the monthly count.
- There are 116 unseen discount overrides and no "Mark all as seen" for them, so they are clicked one by one. The second or third click arrives while the reload from the first is still filling the database, waits 10 seconds, then fails.
- The sign-in check also timed out at the same moment, for the same reason.

## Changes

1. Mark as seen refreshes only its own list
   - Discount overrides, grading overrides and notifications: after a click, the row disappears straight away and only that list is refreshed.
   - These three actions no longer trigger the page-wide reload on /access.
   - If the save fails, the row comes back with the error message.

2. Mark all as seen for discount overrides and grading overrides
   - One button, one request, with a confirmation showing the count, as Notifications already has.
   - Works for the superadmin and for the all-branch password; branch passwords stay refused as today.

3. Make the paid / unpaid summary fast
   - One request for all branches instead of 13, calculated in a single pass over the students instead of student by student.
   - Same figures as today: same current term per branch, same paid, unpaid and no-invoice rules (`_term_payment_status`).
   - Check before and after: the numbers for every branch must match exactly.

4. Make the monthly student count fast
   - Same single-pass approach, same rule (paid weeks over half of the month's lesson weeks).
   - Check before and after for 2026 and 2027.

5. Stop the page-wide reload from restarting slow figures
   - After a save on /access, the paid / unpaid summary and monthly count reload only when the save could change them (invoices, payments, students), not after seen marks, notes or notices.

## Checks

- Compare old and new summary and monthly figures for all 13 branches; any difference stops the change.
- Time both requests before and after.
- In the app: click Mark as seen several times quickly and Mark all as seen, on both the superadmin dashboard and /access, with simulated saves so no real override is marked.
- Confirm the unseen count in the database is unchanged after testing.

## Technical details

- `src/utils/accessAutoRefresh.ts`: exclude `*_mark_seen*` RPCs from the global `invalidateQueries()`; for other writes, skip the `access-student-payment-summary` and `public-student-counts-by-month` keys unless the write touches invoices, payments, students or entitlements. Add cases to its test.
- `DiscountOverridesList.tsx`, `GradingOverridesList.tsx`, `NotificationsList.tsx`: optimistic removal via `setQueryData`, rollback on error, per-row busy state.
- Migration: `access_discount_override_mark_seen_many(p_password, p_ids uuid[])` and `access_grading_override_mark_seen_many`, SECURITY DEFINER, same all-branch gate as the single versions, execute granted as the existing ones. Superadmin mode uses one `update ... in (ids)`.
- Migration: rewrite `get_access_student_payment_summary` and `get_public_student_counts_by_month` set-based (joins and aggregates over `_term_class_lines`-equivalent rows rather than a per-student plpgsql call), keeping signatures and return columns. If a set-based rewrite cannot reproduce `_term_coverage` exactly, keep the function bodies and cut the fan-out to one all-branch call instead, and report it.
- `SummaryTab.tsx`: single all-branch call; keep the Retry link.
- No change to seen-state storage, approval rules or RLS.

## Optional ideas

- The same per-student pattern makes the student directory (about 1 second) and School Fees list slow; they can be sped up the same way afterwards.
