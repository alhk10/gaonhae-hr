# Do not retain abandoned /hello invoices

## Agreed outcome
Apply this to **all new /hello checkout invoices**, including membership, term fees, grading and other purchases.

- Leaving or closing without submitting payment must not leave a new unpaid invoice.
- Existing invoices remain unchanged when a parent abandons a payment attempt.
- Preserve anything with recorded payment activity: pending, verified, partial, rejected or credit payments. Never decide that an invoice is safe to remove from its displayed balance alone.
- Switching to PayNow or a banking app is not cancellation.

## Findings confirmed
- Standalone membership selection calls `hello_add_membership` before payment and opens the resulting invoice.
- The general new-purchase flow calls `submit_public_chat_invoice` from the payment submission handler, after uploading payment proof where applicable.
- Existing adjustment cleanup checks snapshots older than 30 minutes; it is not a general cleanup mechanism for every new checkout.

## Recommended approach
**Keep an unpaid selection as a checkout, not an issued invoice. Create the invoice and record the payment together when the parent submits payment.**

This avoids relying on a browser-close message, which phones and browsers cannot reliably deliver. A closed checkout leaves no new invoice to delete, and opening a banking app does not destroy what the parent is paying for.

## Implementation order

### 1. Trace every creation path
Inspect the live invoice-creation and payment functions, membership popup and standalone action, combined membership/term payments, grading, products, competitions and seminars. Separate:
- new purchases that can remain checkout selections;
- payment attempts against existing invoices;
- submission records that only create invoices after payment processing.

Check triggers and dependencies for memberships, discounts, credits, grading, entitlements, bookings and duplicate-payment protection before modifying creation timing. Preserve event-registration rules; do not silently treat unpaid registration requests as invoices.

### 2. Defer new invoice creation
- Remove invoice creation from selecting a new membership and from any other pre-payment selection path discovered in step 1.
- Show the itemised amount and payment instructions from a server-validated checkout quote; do not display a fabricated invoice number.
- Retain the selected membership tier and other items through a banking-app switch.
- At submission, revalidate the recognised student session, prices, exemptions, discounts, availability and duplicate membership rules.
- Create the invoice, its lines and the submitted payment in one transaction. If that fails, leave no unpaid invoice behind.
- Issue the real invoice number only after successful submission.
- Keep the current distinction between submitted payment and verified payment; this change must not auto-verify a proof merely because it was uploaded.

### 3. Preserve existing-invoice payments
- Reopening an existing unpaid invoice must not turn it into a disposable checkout.
- For new membership added while paying an existing invoice, hold the added membership as a checkout selection until payment submission; preserve the original invoice if the parent leaves.
- Preserve the existing rule that membership added after term fees are already paid uses a separate invoice, created together with its payment.
- Keep split-payment allocations, reciprocal notes, GST-inclusive membership pricing and recorded credits accurate.
- Continue reverting temporary unpaid discount changes on existing invoices without deleting those invoices.

### 4. Leaving and retrying
- Back, Cancel and returning to the starting menu discard the new unpaid selections according to the existing navigation behaviour.
- Closing the browser leaves no newly issued invoice because submission has not happened.
- Do not delete on `pagehide`, backgrounding or opening a banking app.
- Use a stable checkout reference and transactional locking so repeated taps, network retries and concurrent tabs cannot create duplicate invoices or memberships.
- If payment succeeded but the response was lost, reopening or retrying retrieves the saved result instead of discarding it.
- If a server-side checkout record is necessary, store it in Supabase with session-scoped access and expire only the checkout record, never an invoice with payment activity.

### 5. Verify all affected workflows
Add focused regression tests and check desktop and phone behaviour for:
- membership selected then Back/Cancel/close: no new invoice or membership entitlement;
- term fees, grading and other new checkout selections abandoned: no new invoice;
- banking-app switch then return: selections and quoted amount preserved;
- successful proof submission: invoice and pending/verified payment retained;
- credit-covered checkout: invoice and credit payment retained;
- partial payment, rejected payment and existing unpaid invoice: never removed by abandonment;
- combined term/membership payment and existing-invoice plus new membership: correct totals and allocations;
- retry, two tabs and response loss: no duplicate invoice/payment;
- failed submission: no partial invoice or orphaned linked records;
- cancelled selections do not produce membership badges, lesson entitlements or grading notifications.

## Existing unpaid invoices
Do not bulk-delete historical unpaid invoices as part of this change. INV-202612-0596 and other already-issued invoices remain unchanged until separately authorised and checked for payment or dependent activity.

## Technical details
Reuse the existing Supabase payment transaction and duplicate-reference protections wherever possible. New app-internal orchestration or quotation logic belongs in authenticated/session-validated TanStack server functions; database mutations use migrations and narrowly scoped functions. Do not introduce a privileged browser client or a new Edge Function.

No new periodic invoice-deletion job is proposed. Deferring creation is safer than guessing whether a closed browser means a parent has abandoned a transfer.
