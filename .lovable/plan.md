# Foundation only: allow paying the next step when the previous step is already paid

## What's wrong
Felix is still Foundation 2 (he hasn't graded yet), but he has a paid, verified registration for Foundation 2 >> Foundation 3 (INV-202611-0232). In /hello, the Foundation checklist always starts from the student's current belt and locks that first step as "required". So Foundation 2 >> 3 is forced into the cart again, even though it's paid, and he can't pay for Foundation 3 >> White on its own.

## What changes
1. In /hello grading, the Foundation checklist skips a step that is already paid and not yet graded:
   - Foundation 1 >> 2 paid: the list starts at Foundation 2 >> 3 (required), with 3 >> White optional.
   - Foundation 2 >> 3 paid: the list starts at Foundation 3 >> White (required). This is Felix's case.
   The paid step shows as "Already paid" and stays out of the cart and the total.
2. Grading slots are filtered by the belt after the paid step (Foundation 3 for Felix), so the slots shown suit the new step.
3. The payment is accepted when it's for the same grading slot as the paid step, because it's a different step and not a duplicate. Paying the same step twice is still blocked.
4. Once verified, the new step is recorded as its own grading entry under the same grading, like combined Foundation invoices already are. Each step gets its own result and certificate.
5. This exception applies only to Foundation steps. Every other belt keeps today's rules.

## Technical details
- New public RPC `hello_paid_pending_gradings(p_session …)` (validated /hello session) returns the target belts of Foundation grading_registrations that have a paid invoice line and no result yet. Alternatively, extend `hello_grading_eligibility` with that list.
- `PublicHelloChat.tsx`: compute `effectiveStartBelt` from the highest paid pending target, and use it for `startIdx`, the default selection, `computeNextGradingDefault` and the `getPublicGradingSlots` belt argument.
- Duplicate-payment insert trigger: for Foundation steps only, treat it as a duplicate only when the same student, slot **and** belt step (`_grading_effective_belts`) already have a paid entry.
- `_hello_link_grading_item` / `_grading_steps`: confirm that a lone "Foundation 3 >> White" line becomes a new registration (current Foundation 3) without overwriting the existing 2 >> 3 one.
- Add a unit test for the start-level calculation (paid 1 >> 2 → start at Foundation 2; paid 2 >> 3 → start at Foundation 3; non-Foundation belts unchanged).

---

# Also fix: Loki sees the wrong Black Tip grading and no slot

## What's wrong
Loki Cong Kai Lok (Balmoral, born 12/06/2015, age 11, Black Tip) is offered **Black Tip >> 1st Dan ($470)**. The only upcoming Black Tip slot, "Black Tip > 1st Poom" on 19/12/2026 (under 15s), accepts only the **1st Poom** product, so no slot matches and Continue stays disabled. /hello picks the first "Black Tip >>" product it finds and ignores the student's age.

## What changes
- For Black Tip students, /hello chooses **1st Poom** for students under 15 and **1st Dan** for students 15 and over, based on the date of birth. Loki will see Black Tip >> 1st Poom and the 19/12 slot.

## Technical details
- `computeNextGradingDefault` (in `src/utils/nextGradingProduct.ts`) takes the student's DOB (or age), and when several "<belt> >>" products match, it picks Poom or Dan by age (under 15 = Poom). Add unit tests: 11-year-old Black Tip gets 1st Poom, 16-year-old gets 1st Dan.
