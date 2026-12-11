# Caleb (Yishun) 2027 Term 1 discount check

## What I found
- Caleb Chan's home branch is Yishun, and he has no new 2027 Term 1 invoice. The $30 is only what the /hello price card shows.
- His full term is 12 × $38.75 = $465.00. The card shows $435.00, which is $30 off: early $10 + 2027 extra $10 + sibling $10. That is the rule from before this morning's change.
- With the new rule the server allows $25: early $5 + extra $10 + sibling $10. The new rule only went in a few minutes before the screenshot, and it isn't on the published site until you publish, so the card was probably still using the old rule.
- I also found a real display bug on the same card: the **4 weeks** option takes off the full $10 sibling discount, showing $145.00. A 4-week payment should get only $5, so it should show $150.00. The cart and server already use $5, so the card and the checkout disagree.

## What will change
- The /hello price card works out the 4-week and full-term savings with the same rules as the cart: 4 weeks gets $5 sibling, and Yishun gets $5 early.
- I'll check Caleb's card in the preview. Full term should show $440.00 (Save $25), and 4 weeks should show $150.00.
- I'll check the same card for a non-Yishun sibling student: full term should save $40.
- After the check, publish so families see the new amounts.

## Technical details
- `PublicHelloChat.tsx` `ProductRow`: replace the raw `siblingDiscount` in `fourWeekTotal`/`termTotal` with `siblingAmountFor(weeks, total_weeks, siblingDiscountRaw)` per plan. The early amount already passes `earlyBranch`.
- Browser check in the preview with Caleb's details (Yishun, 09/07/2018) on 2027 Term 1.
