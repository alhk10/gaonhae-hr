# Audit: paying for 2027 Term 1 on /hello and with manual invoices

## What the live data already shows
- I checked about 200 invoices with a 2027 Term 1 class line. Their totals (subtotal, GST, total, paid) look right. No paid or verified invoice has a paid amount different from its total.
- The problem is in the lines. On about 100 invoices (146 drafts plus 33 verified, mostly made by staff in /access on 05/12/2026), the class line still has the discount taken off and GST already added, and the separate Early, Sibling and 2027 Early discount lines take the discount off again. Example: INV-202612-0066 shows a class line of S$615.85 and a Sibling line of –S$20. The lines add up to S$595.85, but the invoice total is S$615.85.
- On some invoices (such as INV-202612-0058), the GST on the class line was worked out from an old discount amount. The lines show S$51.30 GST, but the invoice shows S$50.40.
- Risk: the PDF, Edit invoice, line refunds, the grading and summary amounts, and the membership top-up read the lines. They can show or charge the wrong amount, even though the invoice total is right.
- 2027 memberships: 3 invoices from /hello have a membership record. 22 older invoices have a membership line but no record. These are 2026 memberships, so that is expected.

## Steps
1. Trace how each path makes and changes a Term 1 2027 invoice, and compare it with the saved rows:
   - /hello: choose a term, membership prompt, early and prepay discounts, sibling discount, checkout, proof scan, auto-verify, membership record.
   - /hello outstanding invoice payment: the Outstanding invoices pop-up (after notices), Pay and Pay now, the membership prompt or skipping it when a membership line exists, prepay discount added or removed by the term start date, the amount shown versus the saved balance, using student credit, partial and split payments, proof upload and scan, auto-verify to the cent, shortage and overpayment queues, and putting the invoice back to how it was if the family leaves without paying, including the 30-minute cleanup.
   - /access: Create invoice, Pay School Fees, Edit invoice (full edit and the version that needs approval), recording a payment.
2. Find the cause of the double-counted discount lines. The likely place is the step that splits discounts into their own lines, when the invoice was made with the discount already inside the class line. Fix it so the class line always keeps the full price, and the GST is worked out after the discount, as the rule already says.
3. Repair the lines on the affected invoices so they add up to the saved total. Do not change any invoice total, payment or paid status. Log every change and check again that no invoice has lines that don't add up.
4. Add regression tests for: a manual invoice with Sibling, Early and 2027 Early discounts; Yishun's S$5 early and S$10 sibling; a 4-week plan; a /hello checkout with a membership; prepay revert after the term starts; an outstanding invoice paid in two parts; a staff membership line left unchanged when the family leaves without paying.
5. Check the screens in the preview: a /hello Term 1 checkout and the outstanding-invoice payment flow (for example AARI's INV-202612-0121), plus the invoice PDF. Staff screens can only be checked through data and tests, because a signed-in preview isn't available for this project.

## Technical details
- Check every Term 1 2027 invoice for: sum of line totals = invoice total, sum of line GST = invoice GST, coverage start and end on 02/01/2027 to 26/03/2027.
- Suspected code: `_split_line_discounts`, `InvoiceDialog` save, `submit_public_chat_invoice`, `hello_apply_prepay_discount`.
- The repair runs as a logged migration. It keeps the saved header amounts, so payments and auto-verify are not affected.
