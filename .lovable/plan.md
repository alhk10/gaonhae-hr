# Membership tab and membership badges in /access

## What you'll get
- A new **Membership** tab in /access, right after School Fees, laid out like School Fees: one row per membership payment with student (clickable), branch, tier, invoice number (clickable, opens the invoice and payment details), amount, payment date, status (pending / verified / rejected / shortage), proof image, and Verify / Reject actions for the same people who can do this in School Fees.
- Same filters and sorting as School Fees: status filter, branch filter (follows the active /access branch), search, sort by invoice date or payment date (newest first by default).
- Summary counts: how many students have Basic / Silver / Gold / Platinum, and how many eligible students (Singapore, active) have no 2027 membership yet, with a "No membership" filter so staff can chase them.
- Private lessons left and expiry date shown on each row (e.g. "Gold · 1 of 2 private lessons left · expires 31/12/2027").
- A coloured membership badge next to each student's name in the Students tab and the Attendance tab, only when the membership invoice is paid or verified:
  - Basic: grey / slate
  - Silver: silver-grey with light border
  - Gold: amber
  - Platinum: dark indigo / black with white text
  Unpaid memberships show no badge.

## Rules
- A membership counts as paid when its invoice line is on a paid or verified invoice; pending payments show in the tab but give no badge.
- Verification, shortage and overpayment follow the same shared rules already used for School Fees (exact-cents auto-verify, shortage resolution, overpayment approval queue). No new payment logic.
- Branch passwords see only their branch(es); the all-branch password and superadmin see all.

## Technical details
- New SECURITY DEFINER RPC `access_membership_list(p_password, p_status)` gated by `_access_scope_read`, returning rows from `student_memberships` joined to `invoice_items`, `invoices`, latest `payments` (status, amount, scanned amount, proof URL, created_at) and `students`/`branches`, plus eligible students without a 2027 membership.
- New RPC `access_membership_badges(p_password, p_student_ids uuid[])` returning `student_id, tier` for paid/verified memberships of the current year, used by StudentsTab and AttendanceTab in one batched call.
- New `src/components/grading-list/MembershipTab.tsx` reusing SchoolFeesTab pieces (InvoicePaymentsList preview, SummaryApprovalRow-style actions, PayBadges, existing verify/reject payment RPCs for the invoice's payment).
- New `src/components/common/MembershipBadge.tsx` with the tier colour map, rendered beside existing pay badges.
- Register the tab in `PublicGradingList.tsx` after `school-fees`; add tab name to page-access settings if tabs are permission-gated; ensure new RPC names are classified correctly in `accessAutoRefresh.ts`.
- AGENTS.md rule: membership tab/badges read only through the two access RPCs; badge only for paid/verified.
