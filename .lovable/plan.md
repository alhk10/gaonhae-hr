# Membership prompt should show every time for students without a 2027 membership

## What I found (EVRAN LIM, Bukit Merah, no membership — from the video and data)
1. **"Later" switches the prompt off for the rest of the visit.** After pressing Later once, the student is remembered as "answered", so Pay Term Fees, Pay now and paying a 2027 invoice all skip the prompt. This memory also survives going back to the start and entering the same student again, which is what the video shows on the second try.
2. **Clicking quickly skips it silently.** The check "does this student need a membership?" loads in the background after the student is found. If Pay Term Fees is clicked before it finishes (or if it failed once), the prompt is skipped with no retry.
3. **Two separate membership pop-ups with separate "Later" memory.** The pop-up after login and the one on payment buttons use different checks, so one can show while the other doesn't.

## Changes
- "Later" only skips the prompt for that one action. The next Pay Term Fees, Pay now or Pay invoice click asks again, as long as the student still has no 2027 membership.
- Going back to the start or entering a student again clears all prompt memory.
- On a payment click, wait for (or re-fetch) the membership check before deciding, instead of skipping when it hasn't loaded.
- After a membership is added or paid, refresh both checks so the prompt stops immediately.
- Existing rules stay: Singapore students only, no prompt when the invoice already has a membership line, nothing saved until the student pays.

## Check
- In the preview as EVRAN LIM: Notice → membership pop-up → Later → Pay Term Fees shows the prompt again → Later → fee screen → Back → Pay Term Fees shows it again → restart and re-enter → shows again. No real membership saved.

## Technical details
- `PublicHelloChat.tsx`: remove the visit-wide `membershipLaterFor` gate (keep a per-action skip flag only); reset membership state when `matched.id` changes or on restart; make `startPayTermFees`, `startPayInvoices` and `handleFeesContinue` async and call `refetchMembershipOffer()` when data is missing/stale before deciding.
- `MembershipPopup.tsx`: its `dismissed` only hides the login pop-up; invalidate `hello-membership` and `hello-membership-offer` together after a pick.
