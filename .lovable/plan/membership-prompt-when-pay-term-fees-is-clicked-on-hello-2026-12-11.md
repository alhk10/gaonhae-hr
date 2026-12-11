# Membership prompt when "Pay Term Fees" is clicked on /hello

## What is happening now
ABDULLAH ABDUR RAHMAN (Kembangan, Singapore, no 2027 membership) is eligible: the membership offer check returns all four options. Clicking Pay Term Fees doesn't show the prompt, though. It only appears later, after a 2027 term is picked and Continue is pressed. If the student picks a 2026 term, it never appears.

## Change
- Clicking Pay Term Fees shows the membership prompt (Basic / Silver / Gold / Platinum / Later) straight away for eligible Singapore students with no 2027 membership.
- Choosing a tier saves it for this payment. It's added as a line to the term fee cart when the student continues, the same way as today, and nothing is saved unless they submit.
- Later goes straight to the term fee screen and isn't asked again this visit.
- The Continue step no longer asks a second time if the student already answered at the Pay Term Fees click.
- Grading-only flows and non-Singapore students are unchanged.

## Technical details
- `PublicHelloChat.tsx`: the Pay Term Fees button calls a new `startPayTermFees()`. When `membershipPromptAllowed` is true, it sets `membershipAsk({ kind: 'fees-start' })` and opens the category after a choice is made.
- `handleMembership*` handles `fees-start`: the chosen tier is stored in `feesMembershipRef` and the existing `handleFeesContinue` puts it in the cart. Later sets `membershipLaterFor`.
- `handleFeesContinue` skips the prompt when it has already been answered (ref set or Later).
- Check in the browser as ABDULLAH: Pay Term Fees → prompt → Later → fee screen. Don't save a real membership.
