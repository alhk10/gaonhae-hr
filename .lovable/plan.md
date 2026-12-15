# Add Pay Membership Fees to /hello

## Goal

Add **Pay Membership Fees** immediately below **Pay Term Fees** in the recognised student's action menu. Show it when the student's 2027 annual membership still needs payment, including before 2027 Term 1 fees are paid. Hide it once the membership is paid.

## Student flow

- Use the existing Singapore 2027 membership tiers, server-calculated prices, GST-inclusive totals and private-lesson benefits.
- Keep Carpe Diem, Headquarters and employee exemptions: exempt students do not see the button and the server refuses membership creation for them.
- If no membership invoice exists, the button opens the existing tier-choice dialog. Choosing a tier creates one membership-only invoice at the server price and opens the existing invoice-payment screen.
- Remove the current requirement to pay 2027 Term 1 before buying membership alone. The automatic post-Term-1 membership prompt remains unchanged; the new button simply provides an earlier, deliberate route.
- If an unpaid or partially paid invoice already contains the 2027 membership, skip tier selection and open that invoice for payment. Show its actual remaining balance and all invoice items so a combined invoice cannot be mistaken for a membership-only charge.
- Repeated clicks, retries or double taps reopen the same outstanding membership invoice rather than create duplicates. A paid or fully credit-covered membership cannot be bought again.
- Back from tier selection returns to the student action menu without creating an invoice. Back from the payment screen keeps the deliberately created invoice outstanding; the next button click reopens it.
- Successful payment refreshes the membership state and invoice list, so the button disappears when the balance reaches zero. Existing proof upload, credit use, payment verification and Back navigation continue to apply.
- Do not change term-fee checkout, automatic membership prompts, tier prices, GST handling, staff membership records or Morley membership behaviour.

## Membership states

- **No membership line:** show the button and offer all available tiers.
- **Outstanding membership invoice:** show the button and reopen that invoice; preserve its original tier.
- **Partially paid membership invoice:** show the button and collect only the remaining balance through the existing payment flow.
- **Paid or verified at zero balance:** hide the button and refuse another membership purchase.
- **Exempt or outside the existing Singapore 2027 membership scope:** hide the button.
- Keep the new button's `needs_payment` state separate from the existing prompt's `eligible` state. An existing unpaid membership invoice must not trigger another membership offer during term-fee checkout.

## Technical changes

### Database

- Extend the session-validated `hello_membership_offer` response with explicit payment state: whether payment is still needed, any open membership invoice ID/number/balance, and tier options only when a new choice is allowed.
- Determine paid state from live membership lines and their invoices, rather than treating the mere existence of `student_memberships` as paid; that record can already exist for an unpaid invoice.
- Update `hello_add_membership` so it no longer requires `_membership_t1_invoice`, returns an existing open membership invoice idempotently, and still refuses when the membership is already paid.
- Retain the validated /hello session, Singapore/exemption checks, per-student advisory lock, server-side tier/product lookup and `_membership_own_invoice` pricing.
- No new tables or columns are required.

### Frontend

- In `PublicHelloChat.tsx`, render the new button directly after Pay Term Fees from the extended membership state.
- Add a standalone membership action to the existing `MembershipChoiceDialog` flow, while keeping the existing term-fee and outstanding-invoice prompt variants intact.
- Reuse `getChatInvoices`, `openPayInvoices` and the existing payment screen for both new and previously issued membership invoices.
- Invalidate both membership queries and the invoice queries after creation and successful payment; prevent concurrent clicks with the existing saving/submit guards.
- Add a small pure membership-action helper if needed to keep paid/open/new-choice decisions testable without changing checkout logic.

## Verification

- Database rollback tests: standalone Basic before Term 1 costs S$40.00 with GST included and no extra GST; higher tiers keep their existing prices and benefits.
- Reopening unpaid and partially paid invoices creates no new invoice or membership line and preserves the chosen tier.
- Repeated/concurrent creation returns one invoice; paid, exempt, invalid-tier and invalid-session attempts are refused.
- Existing term-fee membership prompts still work and do not offer a second membership when an unpaid membership invoice already exists.
- Frontend tests cover each membership state and the new button's placement and action.
- Desktop and mobile browser checks cover: no Term 1 payment, new tier selection, existing unpaid invoice, partially paid invoice, paid/exempt hidden states, Back behavior and query refresh after a simulated successful payment.
- Use controlled responses for interactive payment checks; do not create or pay a real student's invoice during verification.
