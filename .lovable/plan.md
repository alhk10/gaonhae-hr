# Singapore prices include GST from 2027 Term 1

## What changes
- From **2027 Term 1** (starts 02/01/2027), Singapore prices are treated as **GST included**: the price you set is what the family pays, and the invoice shows the GST portion inside it (same as Australia today).
- Australia stays as it is (already GST included).
- You set the new 2027 Term 1 prices yourself in Products & Inventory → scheduled price (calendar button). Nothing is repriced automatically.
- Earlier terms and all existing invoices keep "price + 9% GST" exactly as charged.

## Where it applies
- Create / Edit Invoice in /access: tax mode defaults to "Included" when the invoice's class lines are for 2027 Term 1 or later at a Singapore branch (staff can still switch it).
- Pay School Fees dialog and /hello term-fee checkout: totals for 2027+ terms no longer add 9% on top.
- Server checks for /hello invoices, uniform/guards and Limited Edition auto-invoices, studio rental quotes and external invoices use the same rule, so the server and screen totals agree.
- Non-term items (uniforms, guards, Limited Edition, rentals) switch to GST included from 02/01/2027 by invoice date.
- Limited Edition popup stops adding GST on display from that date (price shown = price paid).
- Invoice PDFs already show Subtotal > Discount > GST > Total; inclusive invoices show "GST (9% incl.)".

## Technical details
- New helper `taxInclusiveFor(country, { termStart?, invoiceDate })` in `src/utils/taxMode.ts`; Singapore returns true when termStart (or invoice date for non-term items) ≥ 2027-01-02. Cutover date stored in `system_settings` (`sg_gst_inclusive_from`) so it can change without code.
- Replace direct `COUNTRY_TAX_INCLUDED` reads in `InvoiceDialog.tsx`, `invoiceService.ts`, `ProductDetailDialog.tsx`, `externalInvoiceTotal.ts`, `PaySchoolFeesDialog.tsx`, /hello checkout, `LimitedEditionPopup.tsx`.
- SQL: add `_tax_inclusive_for(branch_id, term_start date, on_date date)` and use it in `submit_public_chat_invoice`, `create_access_invoice`, `create_external_invoice`, `_guards_auto_invoice`, `_studio_rental_quote`. Discount amounts (Early $10, Sibling $20/$10/$5) stay the same values, subtracted from the inclusive total.
- Mixed invoice (2026 Term 4 + 2027 Term 1 lines): uses the latest line's term; flag to staff with a small note.
- Tests: `taxMode.test.ts` (SG 2026 T4 exclusive, SG 2027 T1 inclusive, AU always inclusive) and updated `invoiceTotals` cases.
- Record rule in AGENTS.md; update the GST memory note.

## Not included
- Setting the new prices (you'll enter them).
