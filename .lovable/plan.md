# Let students pay only the next Foundation step when the earlier one is already paid

## What's wrong
Felix is still Foundation 2 (he hasn't graded yet), but he has a paid, verified registration for Foundation 2 >> Foundation 3 (INV-202611-0232). In /hello, the Foundation checklist always starts from the student's current belt and locks that first step as "required". So Foundation 2 >> 3 is forced into the cart again, even though it's paid, and he can't pay for Foundation 3 >> White on its own.

## What changes
1. In /hello grading, the Foundation checklist skips any step the student has already paid for and not yet graded. For Felix it starts at Foundation 3 >> White, which becomes the required step. The paid step shows as "Already paid" and stays out of the cart and the total.
2. Grading slots are filtered by the belt after the paid step (Foundation 3 for Felix), so the slots shown suit the new step.
3. The payment is accepted when it's for the same grading slot as the paid step, because it's a different step and not a duplicate. Paying the same step twice is still blocked.
4. Once verified, the new step is recorded as its own grading entry under the same grading, like combined Foundation invoices already are. Each step gets its own result and certificate.
5. Other belts (not Foundation) work the same way: if the next grading is already paid and not yet graded, /hello says so instead of asking to pay again.

## Technical details
- New public RPC `hello_paid_pending_gradings(p_session …)` (validated /hello session) returns target belts of grading_registrations with a paid invoice line and no result. Alternatively, extend `hello_grading_eligibility` with that list.
- `PublicHelloChat.tsx`: compute `effectiveStartBelt` from the highest paid pending target, and use it for `startIdx`, the default selection, `computeNextGradingDefault` and the `getPublicGradingSlots` belt argument.
- Duplicate-payment insert trigger: treat it as a duplicate only when the same student, slot **and** belt step (`_grading_effective_belts`) already have a paid entry.
- `_hello_link_grading_item` / `_grading_steps`: confirm that a lone "Foundation 3 >> White" line becomes a new registration (current Foundation 3) without overwriting the existing 2 >> 3 one.
- Add a unit test for the start-level calculation (current Foundation 2 with paid 2 >> 3 → start at Foundation 3).
