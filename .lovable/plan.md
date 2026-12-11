# Fix: membership prompt missing after "Pay now" in the Outstanding invoices popup

## What I found
- AARI's invoice INV-202612-0121 is for 2027 Term 1 at Balmoral, and AARI has no membership yet, so the prompt should have appeared.
- The system confirms AARI's /hello visit qualifies for the prompt: it returns all four membership options.
- When "Pay now" (or "Pay") is pressed in the Outstanding invoices popup, the membership prompt opens but the Outstanding invoices popup stays open on top of it. The prompt ends up hidden behind it or closes straight away, so nothing seems to happen.
- If this was tried on gaonhae.app, note that the live site isn't updated yet, so it has no membership prompt at all until you publish.

## What changes
- Pressing Pay or Pay now closes the Outstanding invoices popup first, then shows the membership prompt (Basic, Silver, Gold, Platinum or Later).
- Choosing a tier adds it to the invoice and goes to payment. Choosing Later goes to payment unchanged. Leaving without paying removes the added membership, as before.
- The same applies to the Pay buttons in View all invoices.

## Technical details
- In `startPayInvoices` (`PublicHelloChat.tsx`), call `setOutstandingDismissedFor(matched.id)` before `setMembershipAsk(...)`, so `showOutstandingPopup` is false while `MembershipChoiceDialog` is open.
- Make sure `MembershipChoiceDialog` doesn't wait on `membershipShowing` or the other popup checks.
- Check in the preview browser with AARI's details (Balmoral, 02/10/2020): Pay now, then the prompt appears; Later goes to the payment screen; picking Silver shows the line "includes 1 private lesson, expires …" with the higher total; going Back puts the invoice total back to S$637.65.
