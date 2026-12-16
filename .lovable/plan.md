# Split a term across two class products on staff invoices

## What I found

- Staff can already add two class products to one invoice, and the database already adds their paid weeks together. A 10-week line plus a 2-week line therefore counts as 12 paid weeks.
- The second class line does not reliably receive the next unpaid weeks. Its week strip ignores the first line on the same invoice, so both lines can start at Week 1.
- Saving class schedules runs once per line and replaces the invoice’s bookings for that term each time. The second save can therefore remove the first product’s bookings.
- Discounts are calculated per line. A 10-week line is treated as part-term even when another 2-week line completes the term.
- New class lines added while editing an invoice also need their selected covered weeks included in the saved metadata; the current separate coverage-save step only handles existing lines.

## What will change

1. **Staff invoices only**
   - Allow two different class products to share one term on Create Invoice and Edit Invoice.
   - Example: Product A at 1 weekday lesson per week for 10 weeks, plus Product B at 2 weekend lessons per week for 2 weeks.
   - /hello remains unchanged: parents continue choosing one class product.

2. **Continuous, visible week coverage**
   - The first line uses the next available unpaid weeks as it does now.
   - The second line considers the first line’s selected weeks and defaults to the next free week. In the 10 + 2 example, it starts at Week 11 and covers Weeks 11–12.
   - Each product keeps its own week strip, start date, covered range and class schedule.
   - Clearly mark weeks used by another line on the same invoice and prevent overlapping coverage or coverage beyond the term end.
   - Save explicit coverage for newly added lines as well as existing lines, so the database does not have to guess their starts during sequential inserts.

3. **Keep both products’ lesson bookings**
   - Combine all class schedules for the same invoice and term into one booking sync, rather than replacing bookings once per product.
   - Apply this to both invoice creation and editing.
   - Preserve the existing behaviour for attended/absent history, other terms, other invoices, duplicate-slot protection and entitlement lesson counts.

4. **Full-term discounts across the combined lines**
   - When the two lines together cover a full 10- or 12-week term, calculate early-payment and sibling eligibility from their combined weeks, as if they were one full-term line.
   - Apply each discount once per student per term. For example, combined 10 + 2 weeks receives one full-term sibling discount, not a partial discount on each line.
   - Recalculate the automatic discount allocation when a class line is added, removed, or has its term or weeks changed, so no duplicate or stale discount remains.
   - Keep the existing early-payment deadline, branch amounts, 2027 Term 1 extra discount, sibling eligibility and separate Discount invoice lines.
   - Keep existing partial-term behaviour when the combined weeks do not complete the term.
   - Preserve manually forced discounts and their override warnings/logs; paid-invoice edits continue through the existing approval workflow.
   - Invoice totals, GST, PDF lines, paid weeks and grading fee eligibility must all use the same resulting lines.

## Checks

- Create an invoice with two different class products covering 10 + 2 weeks: coverage runs Weeks 1–10 and 11–12 without overlap.
- Verify the second product can have a different weekly schedule; after saving, both products’ expected lesson bookings remain present.
- Repeat through Edit Invoice, including adding the second product to an existing invoice and changing or removing either line.
- Full 10 + 2 coverage produces one early-payment discount and one full-term sibling discount when eligible; 10 + 1 does not receive early payment, and no discount is duplicated.
- Check ordinary and Yishun amounts, the 2027 Term 1 extra early discount, manual overrides and the paid-invoice approval path.
- Confirm the invoice subtotal, discount lines, GST and total agree in the dialog, saved invoice and PDF.
- Confirm the database reports 12 paid weeks and the expected entitlement lessons, and that Attendance and grading eligibility agree.
- Run focused tests plus desktop and mobile browser checks; use rollback-only database checks and simulated writes where appropriate so no real student invoice is changed.

## Technical details

- Add pure helpers near `src/utils/coverageWeeks.ts` / `src/utils/schoolFeePlan.ts` for combining same-term class-line coverage and allocating automatic discounts once across the group. Add focused tests beside the existing discount tests.
- Extend `TermWeekStrip` with optional current-invoice line coverage, overlaid on the database strip without changing `term_week_strip` or the shared `_term_coverage` rules.
- Update `InvoiceDialog.tsx` create/edit flows to resolve and validate each line’s coverage, include new-line coverage in metadata, and recalculate group discounts only when the relevant class lines change.
- Update `lessonBookingService.ts` usage in `invoiceService.ts` and `InvoiceDialog.tsx` to group selected slots by invoice and term before syncing. No new booking ownership field is needed for this narrow fix.
- Reuse `_split_line_discounts` for separate discount rows and the existing invoice recalculation/approval paths. No schema change and no /hello pricing or checkout change are planned.
