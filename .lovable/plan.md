# Show Early Payment and Sibling discounts as separate invoice lines

## What changes for staff and families
Today a class line's discount is folded into one "Discount" figure. After this change, every invoice (on screen in /access and /hello, in the PDF, and in WhatsApp/SMS text) shows the class line at full price, followed by its own labelled lines:

```text
Term 1 2027 – Weekday class (10 weeks)     $420.00
  Early payment discount                   -$10.00
  Sibling discount                         -$20.00
Subtotal / Discount / GST / Total  (unchanged maths)
```

- Any other staff discount on that line still shows as "Discount".
- Totals, GST, credits, term coverage and grading checks are unchanged: this is how the discount is described and shown, not how much is charged.
- Older invoices that only stored one combined discount keep showing a single "Discount" line, unless we can tell they include the sibling discount (already recorded), in which case the sibling part is split out and the rest shown as "Discount".

## Steps
1. When an invoice is created from /hello or /access, record how the line's discount splits into early payment, sibling and other amounts (the sibling amount is already recorded; early payment is added).
2. Show those parts as separate lines in the invoice detail view, the invoice PDF and the shared WhatsApp/SMS text.
3. Check with a new test invoice that has both discounts: the PDF and detail view show two labelled lines and the same total as before.

## Technical details
- Store `metadata.discount_breakdown = { early, sibling, other }` on invoice_items in `InvoiceDialog.tsx`, `PaySchoolFeesDialog.tsx` and the /hello cart (`PublicHelloChat.tsx` → `submit_public_chat_invoice`, which passes metadata through; verify it keeps the key).
- Shared helper `src/utils/discountBreakdown.ts` derives the parts from `discount_breakdown`, else `sibling_discount_amount`, else the whole line discount as "Discount"; used by `invoicePDFGenerator.ts` (student and SMS layouts) and `InvoiceDetailDialog.tsx`, with a small unit test.
- `line_discount` / `discount_value` stay as the single source for totals.
