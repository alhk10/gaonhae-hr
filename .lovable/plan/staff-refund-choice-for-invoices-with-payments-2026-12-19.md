# Staff refund choice for invoices with payments

## Current behaviour
- Staff can request deletion of a paid invoice, but the request saves only the invoice and reason; the approver currently chooses whether payments become student credit.
- The existing `refund_choice` field records the final approval outcome, so it should not also hold the staff request: doing so would erase evidence of an override.
- Superadmin direct cancellation and unpaid/draft invoice deletion already have their own working paths.

## Staff request flow
1. When staff delete an invoice with counted payments, require a reason and an explicit choice:
   - **Refund as student credits**
   - **Cancel & no refund**
2. Show the paid amount beside the choice and do not preselect either financial outcome.
3. Submitting creates the same approval request as today. The invoice, payments, entitlements and bookings remain unchanged while approval is pending.
4. Invoices without payments do not show these options and follow the existing deletion flow.
5. Apply the choice to every existing staff entry point: the invoice detail dialog, invoice editor cancellation request, invoice management list and branch dashboard. The older invoice-action cancellation path stores the same choice in its existing request data rather than introducing another request type.

## Superadmin approval
- Show **Staff choice: Refund as student credits** or **Staff choice: Cancel & no refund** on the website approval rows and the approvals phone-app card, together with the paid amount and reason.
- Opening Approve preselects the staff choice, while leaving both options available to the superadmin or all-branch approver.
- If the approver changes the choice, the confirmation clearly says that it overrides the staff request and states the final outcome.
- Save the final decision separately from the original staff choice. Rejection leaves the invoice untouched.
- Older requests without a saved staff choice display **Staff choice: Not recorded** and retain the current approver-selected behaviour.
- Direct superadmin cancellation remains unchanged.

## Execution scope
- Keep the existing approved-request deletion and cleanup behaviour unchanged; this work changes who proposes the refund outcome and preserves the override history, not the underlying deletion rules.
- Keep current superadmin/all-branch authorization, pending-request duplicate prevention, payment calculations, linked-record cleanup and audit logging.

## Technical changes
- Add nullable `invoice_deletion_requests.requested_refund_choice` with values `credit` or `none`; existing rows remain null. Keep `refund_choice` as the final reviewed outcome.
- Extend `submit_access_invoice_deletion_request` with an optional refund argument, require it for invoices with counted payments, and save the requested choice. Update the authenticated request service to save the same field.
- Return the requested choice from `access_pending_approvals` and the existing superadmin request read.
- Let approval routines use an explicitly supplied final choice, falling back to the staff choice only when a caller omits it; legacy requests retain the existing credit default.
- Extend `DeletionRefundDialog` with the requested initial choice and override wording. Reuse shared choice labels/mapping across staff forms, website approvals and phone cards.
- No new table, payment type, public data access or client-side financial authority is introduced.

## Verification
- Unit-test request mapping, labels, legacy fallback and override selection.
- Run rollback-only database checks for paid requests choosing credit and no refund, unpaid requests, duplicate requests, approval following the staff choice, approval overriding it, and rejection. Confirm the original and final choices remain distinct.
- Check that credit refunds are neither omitted nor duplicated and that no-refund approval creates no credit.
- Exercise staff submission and superadmin approval/override on desktop and mobile with simulated records, including the phone-app card. Confirm pending invoices remain unchanged until approval.
- Do not approve real requests or alter real invoices, payments or credits during verification.
