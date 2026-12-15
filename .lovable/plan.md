# Hide auto-verified payments that fully tally

## What changes

The Notifications card (Superadmin dashboard and the /access Summary) will stop listing an auto-verified payment when all of these are true:

- **Invoice fully paid** – balance is S$0.00, the payments on the invoice add up to the invoice total to the cent, and no payment on that invoice is still pending.
- **Scanned amount tallies** – the amount read from the payment proof equals the amount paid to the cent (the card would show "Difference: Matched").
- **Not a duplicate** – the proof is not flagged as a possible duplicate, and no other payment uses the same transfer.

Split payments are judged together: TYLER KAILE ONG's INV-202612-0516 (S$512.30 + S$230.75 = S$743.05) tallies, so both rows disappear.

Everything else stays listed with Mark as seen, exactly as today. Callback requests are not affected.

## What I found in the current list (46 auto-verified payments)

| Group | Count | After the change |
|---|---|---|
| Fully tallied, proof scanned, not a duplicate | 39 | Hidden |
| Credit used from the student's balance, alongside a tallied proof payment (no proof to scan) | 4 | Hidden – see note |
| INV-202611-0203 – S$18.00 still outstanding | 1 | Stays |
| INV-202612-0426 – proof flagged as possible duplicate of PAY-ACC-20261212014052-8afdf3, yet verified | 1 | Stays |
| INV-202612-0475 – uniform order payment S$699.45 with no scanned amount | 1 | Stays |

So the list drops from 46 to 3.

Note on credits: a credit payment has no screenshot, so there is no scanned amount. I plan to hide it when the invoice is fully paid and every proof payment on that invoice tallies. Tell me if you would rather keep credit rows visible.

Oddities noticed, not changed by this plan:
- INV-202612-0426 was auto-verified although its proof is flagged as a duplicate. It will remain in the list for review.
- Two payments are labelled "amount differs" internally although scanned and paid are equal (INV-202612-0516, INV-202611-0203). The new rule compares the actual amounts, so the stale label does not matter.

## Behaviour details

- Hidden rows are simply not listed; they are not marked as seen. If an invoice later stops tallying within the 14-day window (for example a payment is rejected or the invoice total is edited), its payments reappear.
- The Notifications count and "Mark all as seen" cover only the rows still listed.
- Payment Verification, invoices and payments themselves are untouched.

## Technical details

- New SQL helper `_auto_payment_tallies(payments)` (STABLE, not callable by the public): true when
  - the invoice exists, `balance_due` rounds to 0 cents, the sum of `_payment_counted_amount` over non-rejected payments equals `total_amount` in cents, and no payment on the invoice is pending;
  - the payment has `proof_scan_amount` equal to `amount` in cents, or is a `credit` payment without a proof while every proof payment on the invoice tallies;
  - `proof_scan_status <> 'duplicate'`, no `proof_scan_details.duplicate_of`, `_payment_duplicate_of(...)` is null, and no other non-rejected payment shares the same scanned reference.
- `notifications_list` gains `AND NOT _auto_payment_tallies(p)` in the auto-payments query; the returned shape is unchanged, so `NotificationsList.tsx` needs only its header comment updated.
- Rollback test `supabase/tests/notifications_auto_payments.sql`: single tallied payment hidden; split payments hidden; outstanding balance, missing scan, differing scan, duplicate flag, shared reference and pending sibling each stay listed; credit alongside a tallied proof hidden.
- AGENTS.md rule and memory note so later changes keep one tally rule.

## Verification

- Run the rollback test.
- Compare the live list before and after: expect exactly the 3 rows above to remain.
- Check the card on the /access Summary on desktop and mobile; no payment is marked seen or changed.
