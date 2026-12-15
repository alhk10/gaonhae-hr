# Invoices: never "Paid & Verified" with a balance, and correct GST on INV-202611-0203

## What I found

**INV-202611-0203 (LILY ICE NEO, Yishun, 2026 Term 4)**

- 26/11/2026: created correctly as 12 x S$41.25 less S$10 = S$485.00, plus 9% GST S$43.65 = **S$528.65**.
- 30/11/2026: a PayNow payment was recorded; the proof shows S$510.65 (S$18.00 short).
- 06/12/2026: an approved edit raised the line discount to S$26.52 so the invoice matched the S$510.65 received (GST became S$42.17). The line's saved discount note still said S$10.
- 15/12/2026 04:33: the proof was rescanned. The invoice total was S$510.65 at that moment, so the payment was verified.
- 15/12/2026 04:34: the invoice was opened in the edit window and saved. The window trusted the stale S$10 note, so it wrote Subtotal S$485.00 with the old GST S$42.17 = S$527.17, while the line stayed at S$510.65. The save did not re-check the status, so the invoice kept "Paid & Verified" with S$16.52 outstanding.

The GST was not switched to "included" pricing; S$42.17 is a leftover from the S$26.52 discount. On the correct S$485.00 it is S$43.65.

**A second invoice has the same status problem by another route:** INV-202612-0407 (Bukit Merah, total S$452.35) had S$120.00 of student credit applied, then Verify was pressed on its School Fees row. That button marks the invoice verified without looking at the balance, so it shows "Paid & Verified" with S$332.35 outstanding.

**Five other invoices carry a stale discount note** (INV-202611-0182, 0064, 0169 and INV-202610-0201, 0202). Their totals are correct today, but opening and saving them in the edit window would damage them the same way.

No other invoice is currently marked paid or verified with a balance.

## What will change

1. **Status always follows the balance.** An invoice can only be Paid or Paid & Verified when the payments cover the total to the cent. Otherwise it shows Partially paid (or Unpaid). This is enforced in the database, so every screen and every route obeys it.
2. **The Verify button on School Fees** verifies the payments and then works out the status from the balance, instead of forcing "verified".
3. **Saving an edit re-checks the status** straight away, for superadmin saves and approved edit requests alike.
4. **The edit window opens with the amounts actually saved.** If a line's discount note does not match its saved total, the window shows the discount the saved total implies, so saving without changes never alters the total or GST.
5. **Approved edits store the new discount** on the line, so the note cannot go stale again.
6. **GST rule unchanged:** invoices created before 2027 keep GST added on top of the discounted price; only invoices from 2027 have GST inside the price.

## Corrections to saved invoices

- **INV-202611-0203:** restore to Subtotal S$485.00, GST S$43.65, Total S$528.65 (line discount S$10). Paid S$510.65, **Balance S$18.00, status Partially paid**. The S$18.00 credit added today ("Brought forward from Term 3") is left untouched; staff can apply it to this invoice to settle it.
- **INV-202612-0407:** status becomes Partially paid, balance S$332.35. Amounts unchanged.
- **The five stale notes:** the note is corrected to the discount actually charged. Totals unchanged.

## Checks

- Trial runs (undone afterwards): verify with a balance stays Partially paid; full payment still becomes Paid & Verified; saving an untouched invoice changes nothing; an approved edit keeps the note in step.
- Tests for the edit window using INV-202611-0203's saved figures and one of the five stale lines.
- On screen: open INV-202611-0203 as staff and confirm S$485.00 / S$43.65 / S$528.65, balance S$18.00, Partially paid; open the edit window and leave without saving.

## Technical details

- New `BEFORE INSERT OR UPDATE` trigger on `invoices`: when `status IN ('paid','verified')` and `round(total_amount - amount_paid, 2) > 0.009`, set `partially_paid`/`unpaid` and `balance_due`. Overpaid invoices (balance forced to 0) are unaffected.
- `admin_verify_school_fees_submission`: replace the direct `status = 'verified'` with `recalc_invoice_from_payments`.
- `access_invoice_edit_decide`: write `metadata.line_discount` from each item's `discount_type`/`discount_value` (remove it when zero); it already recalculates.
- `InvoiceDialog.handleSave`: call `recalc_invoice_from_payments` after the header update (confirm the grant first; add a superadmin-checked wrapper if needed). The signed-in approval path (`InvoiceActionApprovals.tsx`) gets the same note fix and recalculation.
- `inferInvoiceEditDiscount` (`src/utils/invoiceEditLine.ts`): when the saved note reproduces none of net, net + tax or full + tax, infer the discount from the saved total; cover with tests.
- Data corrections through the data-change tool, each followed by `recalc_invoice_from_payments`.
- One AGENTS.md line for the status rule.
