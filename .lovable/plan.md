# PayNow QR with amount and payment ID, and automatic bank matching

## What you will get

- Every Singapore PayNow screen shows a QR made for that payment: UEN **T18LL1687K**, the exact amount to pay, and the payment ID (for example **PAY-202701-0029**) as the reference.
- Parents can still change the amount in their banking app.
- Each on-screen QR lasts **10 minutes**, with a red countdown.
- Payments are matched to your ANEXT transfers automatically, and the amount is checked to the cent.

## What I found

1. **Your current QR carries only the UEN.** It decodes to T18LL1687K with an editable amount, no amount filled in and no reference. Only the Singapore invoice template has one; Australia has none.
2. **ANEXT's email alerts do not show the payer's reference.** I read one alert in full: it gives the bank's own transaction number, amount, time and payer name, nothing else. The payment ID therefore cannot be read from the alert. It can only be read from the parent's payment screenshot, when their bank shows it there.
3. **Bank matching hardly works today.** Of 718 transfers since 01/11/2026, 2 are matched. The screenshot check verifies most payments first, and bank matching looks only at payments still pending, so it finds nothing.
4. **Amount and time can close that gap.** For 335 of 521 PayNow transfers since 01/12/2026, exactly one payment has the same amount and a screenshot time within 3 minutes. Another 15 fit more than one payment, and 39 have no payment with that amount within a day.
5. **Payment IDs are created too late.** Today the ID is made when the parent submits, after they have paid. It has to be reserved when the QR is shown.

## How it will work

```text
Payment screen opens -> payment ID reserved -> QR shows UEN + amount + ID
Parent pays          -> uploads screenshot  -> amount, time and ID are read
Parent submits       -> payment saved under the same ID
ANEXT alert arrives  -> matched to the payment -> amount confirmed by the bank
```

### QR and payment screens

- The amount is what is actually due, after credit and discounts. If it changes, the QR updates and keeps the same payment ID.
- The UEN, amount and payment ID appear under the QR with copy buttons. Parents on a phone cannot scan their own screen, so the download button stays.
- Reserving an ID does not create an invoice or payment. If a parent leaves, nothing unpaid is kept, as you asked before. Unused IDs leave gaps in the numbering.
- One transfer covering several invoices uses one ID. The first payment takes that ID; the others keep their own numbers and record the shared one.
- Used on: `/hello` (new payments and unpaid invoices), Limited Edition, competitions, seminars, studio rental, the staff payment window, and the student portal's school fee and grading payments.
- Singapore invoice PDFs with a balance due get a QR for that balance. Fully paid PDFs and Australian invoices stay as they are.
- The UEN becomes a setting on the Singapore invoice template. If it is empty, the uploaded QR image is shown.

### 10-minute timer

- A red countdown sits directly under the QR: **QR expires in 09:59**. It keeps correct time while the parent is in their banking app.
- At 00:00 the QR is covered, download and copy are switched off, and the card shows **QR expired** in red with a **Get new QR** button.
- **Get new QR** checks the amount due again and starts another 10 minutes. It keeps the same payment ID, so a payment made with the first QR still matches.
- The timer limits only the QR. A parent who paid in time can still upload the screenshot and submit after it reaches 00:00, and nothing they entered is cleared.
- If the amount changes, a new QR is made and the timer restarts.
- The expiry time is also written into the QR, so a saved copy can be refused by the banking app. I have not confirmed that every bank enforces this to the minute; the bank scan test below checks it.
- Invoice PDFs have no timer or 10-minute expiry, because families often pay them days later.

### Automatic checks

| What is found | Result |
|---|---|
| Screenshot amount equals the amount due, and the payment ID matches or is not shown | Verified automatically, as today |
| Screenshot shows a payment ID already used by another payment | Held for staff: "Receipt belongs to PAY-…" |
| Screenshot shows an unused payment ID from an earlier attempt | Accepted, because the parent may have reopened the page |
| One bank transfer and one payment agree on amount to the cent, and on time within 3 minutes | Linked and marked **Confirmed by bank** |
| Several payments or transfers fit | Left in Needs review with suggestions |
| Parent paid less | Existing shortage approval |
| Parent paid more | Existing credit-first overpayment approval |

- A bank match on a payment that is already verified only adds the bank confirmation. It does not change the amount, who verified it or the invoice.
- A pending payment is verified by a bank match only if the bank amount, the screenshot and the amount due all agree. Anything else goes to staff.
- Matches made on amount and time do not add a remembered payer. Only reference matches and staff matches do, so one wrong guess cannot repeat.
- The bank matching page shows the payment ID, the reason for each match and a **Confirmed by bank** filter.

### Earlier transfers

After the new rule passes its tests, run it once over transfers since 01/11/2026. This only adds bank confirmations to payments already verified; no amount, invoice or credit changes. I will report how many were linked and list the transfers with no payment.

## Build order

1. Save the UEN setting and add payment ID reservation.
2. Build the QR with its red 10-minute timer in the shared PayNow card, then add it to each screen listed above.
3. Save payments under the reserved ID on every payment path.
4. Read the payment ID from screenshots and add the "already used" check.
5. Update bank matching and its page.
6. Add the QR to invoice PDFs.
7. Run the one-time match on earlier transfers.

## Checks before it goes live

- Decode generated QRs and compare every field, including the current QR's known content as a reference.
- Test exact, short and excess amounts; repeated submits; several invoices in one transfer; credit plus PayNow; two payments of the same amount at the same time; a reused receipt; a reopened page.
- Test the timer at 00:01 and 00:00, after switching apps, after **Get new QR**, after an amount change, and when submitting a screenshot after expiry.
- Run the database tests with every test record rolled back.
- Check each screen at desktop and phone width, and confirm Australian branches never show PayNow.
- **You or your staff:** before publishing, scan one test QR with DBS, OCBC and UOB. Check the name, amount and payment ID, and that the amount can be changed. Scan a saved copy again after 10 minutes to see whether each bank refuses it. Pay S$1 from one of them so we can see whether the ID appears on the receipt and in ANEXT online banking. I cannot do this from here.

## What this does not do

- The timer does not stop money arriving. If a bank ignores the expiry and a parent pays late, the payment is still accepted and matched.
- It does not make confirmation instant. ANEXT alerts are read every 10 minutes.
- Some transfers will still need staff, mainly when the receipt shows no time or two families pay the same amount together.
- Screenshots still verify payments before the bank confirms them, which is your current rule.

## Optional ideas, not included

- A daily list of payments verified from a screenshot with no bank transfer after two days, to catch false receipts.
- Importing an ANEXT statement, if your S$1 test shows that it lists the payment ID.

## Technical details

- **Payload:** EMV merchant-presented string. Tag 26: `SG.PAYNOW`, proxy type `2`, UEN, editable `1`. Tag 01 `12`, 53 `702`, 54 amount with 2 decimals, 58 `SG`, 59 account name up to 25 characters, 62-01 payment ID up to 25 characters, 63 CRC-16/CCITT-FALSE. Pure helper `src/utils/paynowQr.ts` with unit tests, rendered with the installed `qrcode` package.
- **Timer:** store an absolute `expiresAt` (10 minutes after the QR is made) and derive the remaining time from the clock, rechecking on `visibilitychange`, so background tabs stay accurate. Put the same moment in tag 26-04 as `YYYYMMDDHHMMSS`, Singapore time. If a bank app rejects the 14-digit form in testing, use the date-only form and rely on the on-screen timer. Use the existing `destructive` red, and announce expiry to screen readers once, not every second. The uploaded static QR fallback has no timer.
- **Setting:** `invoice_templates.paynow_uen` and `paynow_name`, seeded for SG only. Returned by `get_public_payment_options`, `get_public_chat_invoices` and `get_public_invoice_full`.
- **Reservation:** new table `payment_references` (`reference` unique, `client_ref` unique, `invoice_id`, `branch_id`, `created_at`, `used_at`), RLS on with no direct client access. A `SECURITY DEFINER` function `reserve_payment_reference` is idempotent per `client_ref`, or per invoice balance for PDFs, returns only the reference, and refuses non-SG branches. `generate_payment_number` keeps its advisory lock and also counts reservations, so a reserved number is never issued twice.
- **Payments:** nullable `payments.transfer_reference`. Consume the reservation in `submit_public_chat_invoice`, `_impl_pay_public_chat_invoice` (also used by `hello_submit_membership_payment`), `access_record_payment`, `_guards_record_payment`, `_studio_rental_create_invoice`, `admin_create_seminar_invoice`, `admin_import_competition_submission` and `admin_import_grading_submission`. Submissions resolve it through their `client_ref`; grading uses `client_ref:index`. The signed-in `paymentService` insert passes it directly. A failed or retried submit must not consume it twice.
- **Scan:** `scan-payment-proof` returns a separate `payment_id` field next to the bank reference. Comparison ignores hyphens, spaces and case. `_payment_duplicate_of` still uses the bank reference. The used-by-another-payment hold sits in `_payments_block_duplicate_autoverify` and `_auto_verify_scanned_submission`, so payments and submissions follow one rule; payments sharing one proof or `client_ref` are exempt.
- **Matching:** `_bank_txn_candidates` also returns auto-verified payments with no bank link. Group by shared proof or `transfer_reference` and compare the group's scanned amount with the transfer. `paid_at` is stored with mixed or missing offsets, so normalise it to Singapore time first. Uniqueness is required in both directions under row locks. `_bank_apply_match` adds only the link and audit entry when the payment is already verified.
- **Sync limit:** `anext-email-sync` retries at most 200 open transfers from the last 14 days, in no set order, and 189 are open now. Order newest first and process in pages so none are skipped.
- **Tests:** unit tests for the payload, ID comparison and time window; rollback SQL tests for reservation concurrency, retries, grouping, short and excess payments, reused receipts and anonymous access; existing bank, overpayment, shortage and abandoned-checkout suites must still pass.
