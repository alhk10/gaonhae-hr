# Record which weeks/month a part-term fee covers

## What is happening now
All three paid for Yishun Term 4 2026 (29/09/2026 – 20/12/2026, 12 weeks):
- Aria Yeo: INV-202611-0484, 4 weeks, paid 30/11
- Ranveer Singh Athwal: INV-202611-0174 + INV-202611-0473, 4 + 4 weeks, paid 25/11 and 30/11
- Jay Ng: INV-202611-0142, 8 weeks, paid 25/11

The invoices do not say which period the weeks are for, so the app assumes returning students pay from the start of term. 8 weeks from 29/09 ends around 23/11, so from today (08/12) they show "Unpaid Term Invoice". Aria's 4 weeks are counted as October.

## What will change
1. When staff add a class line of less than a full term (in Create/Edit Invoice, Pay School Fees and Adjust/details-only edit), a "Covers" picker appears with the term's months (e.g. Oct, Nov, Dec 2026) plus a start-week option. It defaults to the next unpaid weeks for that student, not the term start.
2. /hello monthly/4-week checkout also defaults to the next unpaid weeks and shows the month being paid.
3. The invoice (screen preview and PDF) prints the period under the class line, e.g. "Covers: 24/11/2026 – 20/12/2026 (Nov–Dec)".
4. Paid/unpaid status uses that recorded period: a student is paid while today is inside any period they have paid for. Invoices without a recorded period keep today's rule (counted forward from term start, or first invoice for new joiners).
5. Fix the three students: record their periods and recheck their badges. Proposed: Jay 8 weeks and Ranveer's two invoices = term weeks 5–12 (27/10 – 20/12); Aria 4 weeks = weeks 9–12 (24/11 – 20/12). These need your confirmation before saving.

## Technical details
- Store `metadata.coverage_start` / `coverage_end` (dates) on class `invoice_items`; no new columns.
- Update SQL `_term_paid_weeks` / `_term_coverage` (and `_term_payment_status`, `student_term_coverage` callers) to build paid date ranges from lines with coverage dates, skipping term breaks, falling back to current forward-counting for lines without them. Mirror in `src/utils/termFullyPaid.ts` `termCoverage`.
- Default period = first uncovered teaching week, computed by a shared helper used by `InvoiceDialog.tsx`, Pay School Fees and `/hello` (`submit_public_chat_invoice` validates/sets it server-side).
- `access_invoice_limited_edit` allows changing coverage dates (no price change).
- `invoicePDFGenerator.ts` and invoice preview print the covered range.
- Tests: Skye case (Oct/Nov/Dec monthly invoices), late-period payment (weeks 9–12 shows paid in December, unpaid in October), legacy lines unchanged.
- Data fix via SQL update on the four listed invoice lines after confirmation.
- Record rule in AGENTS.md and update the part-term memory.
