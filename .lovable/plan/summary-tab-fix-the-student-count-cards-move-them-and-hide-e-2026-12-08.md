# Summary tab: fix the student count cards, move them, and hide empty sections

## What's wrong
- The Current students / Paid / Unpaid / No invoice cards never load. The count takes about 50 seconds for all branches, and /access gives up after about 3 seconds, so the cards stay on "…".
- The main cause is that invoice lines have no lookup index. Every student's check scans every invoice line.

## Changes
1. **Speed up the count**: add lookup indexes on invoice lines by invoice and by product, then time the count again. If it still takes more than about 2 seconds, rewrite it so every student is checked in one pass instead of one by one. The paid rules stay the same. Other pages that check term payment status, like Students, Attendance and grading, also get faster.
2. **Move the cards**: put the four student cards and their note directly under "Waiting for approval".
3. **Hide empty sections** on the Summary tab: Waiting for approval, Trial Requests, Grading fee overrides and Discount overrides only show when they have items. Staff on duty, the student cards and For Action stay as they are.
4. If the count fails, the cards show "Couldn't load" with a Retry button instead of "…" forever.

## Technical details
- Migration: `CREATE INDEX IF NOT EXISTS` on `invoice_items(invoice_id)` and `invoice_items(product_id)`. Re-time `get_access_student_payment_summary(null)` with EXPLAIN ANALYZE; the target is under 2 seconds.
- `SummaryTab.tsx`: reorder, and add the error and retry state.
- `PendingApprovalsList`, `TrialRequestsList`, `GradingOverridesList` and `DiscountOverridesList`: return null when the loaded list is empty. Superadmin dashboard behaviour stays the same; use an `hideWhenEmpty` prop set only from the Summary tab.
