# Show invoice edit approvals on /access Summary

## Goal
Pending invoice edit requests (adjustments made by staff) appear in the Summary "For Action" list for the all-branch password (Hp97533488), next to credit refunds and invoice deletions, with Approve and Reject buttons that give the same result as the Superadmin dashboard.

## What staff will see
- A row per pending edit: date, student name (opens profile), invoice number (opens invoice), who asked, and a short change summary (old total → new total, lines added/removed/changed, or the written note).
- Approve: applies the requested lines and totals to the invoice, converts any overpayment to student credit when the request asked for it, and closes the request.
- Approve on a note-only request (no line details): closes the request with a reminder to apply the change in the invoice editor.
- Reject: asks for a reason and marks the request rejected.
- The item leaves the list once decided; it also disappears from the Superadmin dashboard.

## Technical details
- Extend `access_pending_approvals` to return `edits`: pending `invoice_action_requests` with `action_type = 'adjustment'`, joined to invoice number, student name/id, current total.
- New SECURITY DEFINER RPC `access_invoice_edit_decide(p_password, p_id, p_approve, p_reason)`, gated by the all-branch password scope like the other `access_*_decide` functions. On approve it mirrors `InvoiceActionApprovals.tsx`: delete removed items, update kept items, insert new items, set invoice subtotal/tax/total/balance, call `convert_invoice_edit_overpayment_to_credit` when `convertOverpaymentToCredit`, then recalc via existing payment recalculation; marks request approved/rejected with reviewer label. Idempotent: only acts on `status = 'pending'`.
- `PendingApprovalsList.tsx`: add an "Invoice edits" section with the same row layout and buttons; reject uses a small reason prompt.
- Test: rolled-back SQL check that an approved sample edit updates lines and totals once and that a non-all-branch password is refused.
