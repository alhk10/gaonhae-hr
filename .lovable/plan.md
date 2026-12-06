# Hide "Mark seen" on /access Summary tab

On the /access Summary tab (Hp97533488 all-branch password), remove the "Mark seen" button from the Grading Fee Overrides and Discount Overrides lists.

- The lists still show every override, with clickable student names and invoice numbers.
- The Superadmin dashboard keeps its "Mark seen" buttons unchanged.
- Already-seen rows keep their faded look.

## Technical details
- `src/components/common/GradingOverridesList.tsx` and `DiscountOverridesList.tsx`: render the Mark seen button only when `mode === 'superadmin'`.

# Hide closed trial requests on /access Summary tab

- Trial requests marked "closed" disappear from the Summary tab list; new, contacted and booked stay.
- Setting a request to closed removes it from the list right away. The Superadmin dashboard list is unchanged.
- `src/components/common/TrialRequestsList.tsx`: in `mode === 'access'`, filter out `status === 'closed'` rows.

# Show pending approvals on /access Summary tab

Add a read-only "Waiting for approval" card near the top of the Summary tab, visible with the all-branch password (Hp97533488), listing:
- **Credit refunds** pending superadmin approval: student name, amount, reason, requested date.
- **Invoice deletions** pending approval: invoice number, student, reason, requested date.

Student names and invoice numbers open their details, like the override lists. Approving/rejecting stays on the Superadmin dashboard. Branch passwords see only their own branch's requests. Currently 1 deletion request is pending; no credit refund is pending.

## Technical details
- New password-gated SECURITY DEFINER RPC `access_pending_approvals(p_password)` reading `invoice_action_requests` (action_type `credit_refund`, status `pending`) and `invoice_deletion_requests` (status `pending`), scoped with `_access_scope`/`_scope_has` by student/invoice branch.
- New `src/components/common/PendingApprovalsList.tsx`, rendered in `SummaryTab.tsx`; picked up by existing `/access` auto-refresh.
