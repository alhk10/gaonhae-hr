# Show Invoice Discounts and all Invoice Action Approvals in /access Summary (Hp97533488)

## Current state (checked)
- /access Summary already lists invoice adjustments (7 pending), credit refunds and invoice deletions.
- Missing: Invoice Discounts (2 pending, e.g. Naomi Ong) and line-item refunds (2 pending `item_refund` requests).

## What changes
1. New "Invoice Discounts" section in the Summary's For Action list: student, branch, item count, total, discount, Exception product badge, requested by/date, expandable line details, Approve / Reject (with reason).
2. Invoice Action Approvals also include Item Refund requests: type badge, invoice link, student, requested by, date, Approve / Reject.
3. Decisions behave exactly like the Superadmin Dashboard (approved discount creates the invoice; approved item refund creates the credit and cancels the entitlement). Both dashboards stay in sync.
4. Hidden for branch passwords; only the all-branch password (Hp97533488) and superadmin see and act.

## Technical details
- Extend `access_pending_approvals` to return `discount_approvals` (from `invoice_discount_approvals` pending) and `item_refund` rows from `invoice_action_requests`.
- New gated RPCs `access_invoice_discount_decide(p_password, id, approve, reason)` and `access_invoice_item_refund_decide(...)` calling `_access_require_all`, reusing the same server logic the Superadmin flow uses (move client-side approval logic from `invoiceDiscountApprovalService` / `invoiceActionRequestService` into SECURITY DEFINER functions where needed).
- UI in the /access Summary approvals component; auto-refresh after decisions.
- Test: approve/reject rollback check for one discount and one item refund.
