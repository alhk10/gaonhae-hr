# Cancel invoice without refund

## What staff will see
- In the pictured paid-invoice window, keep **Cancel & refund** and add **Cancel & no refund** beside it for superadmins.
- Both choices require the existing cancellation reason. The confirmation area will clearly explain the two outcomes.
- **Cancel & no refund** will:
  - keep the invoice visible with **Cancelled** status;
  - preserve its items, payments and amount-paid history;
  - create no refund credit and release no held credit;
  - use the same entitlement, booking and membership cancellation effects as the existing cancellation;
  - record the reason, zero refund and amount retained in the invoice history.
- Keep the ordinary **Cancel** button as the safe way to close the confirmation without changing anything.
- Unpaid/draft deletion, non-superadmin approval requests, item refunds and permanent deletion-without-refund remain unchanged.

## Technical changes
- Extend the existing `cancelInvoice` service with an explicit refund choice and optional reason; default existing callers to refunding so their behavior does not change.
- Skip both `release_credit_hold` and the `student_credits` refund insert for a no-refund cancellation. Keep payment rows attached to the cancelled invoice.
- Update `InvoiceDetailDialog` to submit the selected refund choice, show accurate confirmation copy, disable both actions while saving, and show the correct success message.
- No database schema or approval-flow change is needed.

## Verification
- Exercise a paid invoice with controlled responses: **Cancel & no refund** sets cancelled status and zero balance, creates no credit, releases no held credit, and preserves the payment rows.
- Confirm **Cancel & refund** still creates the same credit and releases held credit as before.
- Check required reasons, busy states, history text, and desktop/mobile button layout.
- Confirm the real invoice used for visual reference is not cancelled or otherwise changed.
- Run the relevant tests and compilation.
