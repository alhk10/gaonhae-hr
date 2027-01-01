# Lock the PayNow QR amount and payment ID

## Goal
Every PayNow QR the app shows or prints carries a fixed amount and the payment ID, and the parent's banking app does not let them change either.

## What changes for parents and staff
- Scanning the QR in DBS, OCBC, UOB and other banking apps shows the amount already filled in and greyed out, with the payment ID as the reference.
- The line under the QR changes from "You can change the amount" style wording to: "Amount and reference are fixed. Pay exactly S$xx.xx."
- Invoice PDFs: the QR is locked to the balance due at the moment the PDF is downloaded. A PDF downloaded before a part payment still shows the old balance, so the PDF caption adds "Amount valid for this copy only — download a new copy after any payment."
- Staff payment screens (Record payment, Pay School Fees, Pay Grading): the QR follows the amount staff enter, locked once shown. Changing the amount redraws the QR and restarts the 10-minute timer, as today.
- The red 10-minute timer, Get new QR, Download and copy buttons stay as they are.
- Screens that fall back to the uploaded static PayNow image (no branch, no amount, or the payment ID can't be reserved) keep working, since that image cannot carry a fixed amount. The fallback shows "Enter exactly S$xx.xx and reference PAY-… " where a payment ID exists.

## Limits to be aware of
- PayNow QRs have a setting that locks the amount; banks honour it. There is no separate setting that locks the reference: banks show the reference from the QR, and most do not let it be edited, but this depends on each bank's app. The owner test below checks this.
- If a parent types the UEN by hand instead of scanning, nothing can stop them entering a different amount or reference. The existing bank matching and receipt checks still catch those.

## Owner check before publishing
1. Scan one on-screen QR and one PDF QR with DBS, OCBC and UOB; confirm the amount cannot be changed and note whether the reference can.
2. Pay S$1 on a test invoice and confirm the payment ID shows on the receipt and in ANEXT.

## Technical details
- `src/utils/paynowQr.ts`: add `editable?: boolean` to `PaynowQrInput`, default `false`; write tag 26-03 as `0` when an amount is present and not editable (`1` only when `editable` is true or no amount is given). Update doc comment.
- `PaynowQrCard.tsx` and `invoicePDFGenerator.ts` `balanceQr`: rely on the new default; update caption copy.
- `PaymentInfoDisplay` static fallback: show exact amount and payment ID text when supplied.
- Tests: update `paynowQr.test.ts` (locked payload has `0301 0`, CRC valid; ANEXT reference QR still reproduced with `editable: true`); `PaynowQrCard.test.tsx` decodes the rendered payload and asserts the amount is locked; PDF QR assertion in the existing check.
- Browser check `/hello` and `/rental` at 390 and 1280: decode the QR, confirm tag 26-03 is `0`, amount and `PAY-` reference present.
- No database change. Memory already updated to the locked rule.
