# Record which weeks/month a part-term fee covers

## What is happening now
All three paid for Yishun Term 4 2026 (29/09/2026 – 20/12/2026, 12 weeks):
- Aria Yeo: INV-202611-0484, 4 weeks, paid 30/11
- Ranveer Singh Athwal: INV-202611-0174 + INV-202611-0473, 4 + 4 weeks, paid 25/11 and 30/11
- Jay Ng: INV-202611-0142, 8 weeks, paid 25/11

The invoices do not say which period the weeks are for, so the app assumes returning students pay from the start of term. 8 weeks from 29/09 ends around 23/11, so from today (08/12) they show "Unpaid Term Invoice". Aria's 4 weeks are counted as October.

## What will change
1. Week strip when paying: for any class line of less than a full term, a row of the term's teaching weeks appears (Wk 1 … Wk 12 with dates, grouped by month, breaks and holidays skipped). Weeks already paid are greyed out, the weeks this payment covers are highlighted, and unpaid weeks stay plain. Staff can tap a different start week to move the highlighted block; the number of weeks follows the line quantity.
2. Where it appears: Create/Edit Invoice, Pay School Fees and Adjust/details-only edit in /access, and the /hello Pay Term Fees checkout (parents see the highlight and the month, e.g. "Paying for: 24/11 – 20/12 (Nov–Dec)"). It defaults to the next unpaid weeks for that student, not the term start.
3. The invoice (screen preview and PDF) prints the period under the class line, e.g. "Covers: 24/11/2026 – 20/12/2026 (Nov–Dec)".
4. Paid/unpaid status uses that recorded period: a student is paid while today is inside any period they have paid for. Invoices without a recorded period keep today's rule (counted forward from term start, or first invoice for new joiners).
5. Existing invoices (including Aria, Ranveer and Jay) are not changed. Staff can set their weeks later from the invoice's details-only Edit, using the same week strip.

## Technical details
- Store `metadata.coverage_start` / `coverage_end` (dates) on class `invoice_items`; no new columns.
- Update SQL `_term_paid_weeks` / `_term_coverage` (and `_term_payment_status`, `student_term_coverage` callers) to build paid date ranges from lines with coverage dates, skipping term breaks, falling back to current forward-counting for lines without them. Mirror in `src/utils/termFullyPaid.ts` `termCoverage`.
- Default period = first uncovered teaching week, computed by a shared helper used by `InvoiceDialog.tsx`, Pay School Fees and `/hello` (`submit_public_chat_invoice` validates/sets it server-side).
- `access_invoice_limited_edit` allows changing coverage dates (no price change).
- `invoicePDFGenerator.ts` and invoice preview print the covered range.
- Tests: Skye case (Oct/Nov/Dec monthly invoices), late-period payment (weeks 9–12 shows paid in December, unpaid in October), legacy lines unchanged.
- Shared `TermWeekStrip` component used in `InvoiceDialog.tsx`, Pay School Fees and `/hello`; paid weeks come from `student_term_coverage`.
- Record rule in AGENTS.md and update the part-term memory.
