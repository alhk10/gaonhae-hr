# School Fees tab: class fees only

## What changes
The School Fees tab in /access currently lists every payment made through /hello, including grading-only, uniform/guards-only and competition-only payments (about 90 of ~800 rows today).

After the change:
- Payments with no class-fee line (Classes category) are hidden from the tab: grading-only, uniforms, guards, competition, etc. These stay in their own tabs (Grading, Uniforms & Guards, Competition).
- Payments that mix a class fee with other items (e.g. Classes + Grading, about 140 rows) stay in the list, but the item description shows only the class lines.
- The amount, proof, verification, invoice and refund actions for each payment stay exactly as they are (the amount remains the full payment so it still matches the proof).
- Summary-tab counts that drill into School Fees use the same filter, so the numbers agree.

## Technical details
- `get_public_school_fees_list`: add `category` per item (join `products` → `product_categories`), and keep only rows with at least one `Classes` item. Done in a migration so the pending/verified counts in Summary agree.
- `SchoolFeesItem` gets `category?: string`; `itemsSummary` in `SchoolFeesTab.tsx` lists only `Classes` items (Discount lines tied to a class remain hidden from the summary).
- No change to invoices, payments, or other tabs.

## Clickable names and invoice numbers
- Clicking a student name opens that student's details (same dialog as the Students tab). Unmatched payments show the name as plain text.
- Clicking an invoice number opens the invoice details (same dialog used in the Overrides lists), where staff can view, adjust and record payments as usual.
- Works on desktop rows and phone cards.

Technical: reuse the existing student profile dialog (`profileId` state already in `SchoolFeesTab.tsx`) and `InvoiceDetailDialog` keyed by `invoice_id`.
