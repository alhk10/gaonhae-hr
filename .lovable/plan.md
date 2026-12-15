# Membership lost at /hello payment (RILEY GOH, INV-202612-0145)

## What happened

NING YI RILEY GOH (Balmoral), 12/12/2026, one /hello visit:

| Time | Event |
|---|---|
| 10:34 | Parent opens /hello and is recognised |
| before 10:40 | Parent picks Basic membership at Pay. The invoice becomes S$655.86: fees S$637.65, plus S$40.00 membership, less S$21.80 early payment discounts, plus the one-cent rounding error that was fixed on 13/12 |
| 10:40:01 | The membership and the discounts are taken off the invoice again, back to S$637.65 |
| 10:42:16 | Parent uploads the bank proof for S$655.86. The payment is recorded as S$637.65, the invoice shows Paid & Verified, no membership |

The amounts match to the cent, so the parent did choose and pay for the membership.

Why it was taken off: /hello undoes an unpaid membership whenever the page is "left". On a phone, switching to the banking app counts as leaving, so the undo ran while the parent was paying. The pay screen itself kept showing S$655.86. This is the most likely trigger; the records show the undo and its time, not which action caused it. The same undo also runs if the pay screen stays open for more than 30 minutes.

Two gaps let it go unnoticed:

1. When the proof is submitted, nothing compares the amount on the parent's screen with the amount on the invoice.
2. When the proof shows more than the invoice, the payment is verified at the invoice amount and the extra is only shown as an "Overpaid" label in School Fees. No credit or approval request is raised.

## Who else is affected

Checked every /hello payment since 05/12/2026 where the proof differs from the recorded amount:

- RILEY GOH is the only membership case.
- KILIAN TAN, INV-202612-0150: transferred S$594.05 on 08/12, invoice was S$583.15 when the proof was uploaded on 10/12 (the extra 2027 early discount was added on 09/12). S$10.90 overpaid, no credit raised. Not a membership case.
- ARTHUR and VICTORIA CHIANG: one transfer of S$1,242.60 covering both invoices. Correct.
- Nothing is currently stuck: no unpaid membership or discount changes are waiting to be undone.
- The fault is still live, so it can happen again until fixed.

## Changes

1. **Leaving for the banking app no longer undoes the membership.** The pay screen keeps the membership and discounts while the parent is away. Back, or an abandoned visit, still removes them as today.
2. **The amount on screen must match the invoice when the proof is submitted.** If the invoice changed in between, /hello puts the chosen membership and discounts back and continues when the amount matches what the parent saw. If it still differs, nothing is recorded and the parent sees the new amount with a short explanation before paying.
3. **Put RILEY GOH right.** Add the 2027 Basic membership (S$40.00, GST included) and the two early payment discounts to INV-202612-0145, making it S$655.85. Record the payment as S$655.86, as transferred. The extra S$0.01 goes to her credit straight away, as with the earlier membership corrections. The invoice stays Paid & Verified, the membership appears in the Membership tab, and the change is written to the invoice history.

## Not included

- KILIAN TAN's S$10.90 is left for you to decide.
- Raising overpayments automatically from the proof amount. One transfer often covers siblings' invoices, as with the Chiang family, and the system cannot always tell, so automatic credits could be wrong. The "Overpaid" label stays as the prompt for staff.

## Checks

- Trial runs, undone afterwards: submit with a changed invoice is refused and nothing is recorded; a matching amount goes through; RILEY's correction gives S$655.85, S$0.00 balance, one membership, S$0.01 credit, and re-saving raises no second credit.
- On screen at /hello with a test student: pick membership, leave and return to the pay screen, amount and membership unchanged; Back still removes them.
- Membership tab shows RILEY GOH with Basic, paid.

## Technical details

- `PublicHelloChat.tsx`: remove the `pagehide` revert (`revertPrepayDiscountOnUnload`); keep the stage-change revert and the server 30-minute cleanup. Remember the picked tier for the pay screen; on submit, on a mismatch error, call `hello_add_membership_to_invoice` + `hello_apply_prepay_discount` again, refetch, compare with the shown total.
- `pay_public_chat_invoice`: new optional `p_expected_total numeric DEFAULT NULL`; after locking the invoices raise a distinct error when the summed balance differs by a cent or more. Null keeps already-open pages working. `payChatInvoices` passes the shown total.
- Data fix via the existing membership and discount line logic (`_membership_sync`, `_split_line_discounts` conventions, `discount_for_item`), payment amount 655.86, `student_credits` S$0.01 with `reference_id = 'invoice-edit:<invoice id>'`, `invoice_change_logs` entry, guarded to this one invoice.
- Tests: `supabase/tests` case for the expected-total refusal; unit test for the resubmit decision helper.
