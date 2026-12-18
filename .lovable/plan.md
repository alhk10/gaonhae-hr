# Report tab for /access

## Goal
Add a read-only **Report** tab showing products, classes, grading, competitions and seminars in an expandable cascading list. Only the all-branch password may access it.

This is a **paid-sales report with category-specific reporting months**, not a bank cash-flow report: class and grading fees can appear in a different month from their payment date.

## Agreed rules
- Include only fully paid invoices. Exclude partial, unpaid, draft and cancelled invoices; verify the saved balance is zero rather than relying on the status label alone.
- Classes use **four weeks per month**, including months with five teaching weeks, assigned to the months the paid classes cover rather than the payment month.
- Products use **payment received date**.
- Grading fees appear in **the calendar month after the grading is held**, regardless of payment date. December grading fully paid in November appears in January.
- Competitions and seminars use **payment received date**.
- Provide start and end date filters.
- Preserve existing invoices, payments, prices, attendance, grading records and the Finance tab.

## 1. Establish one reliable report calculation
Before adding the screen, trace representative invoice lines through saved payments, discounts, refunds, class coverage, grading registrations and event links.

Use saved invoice items as the financial source. Do not add an order, registration or payment submission again when it already represents the same invoiced item.

- Take amounts and GST from the saved transaction, never today's catalogue prices.
- Assign linked discounts to their own item once. Allocate any invoice-wide adjustment explicitly and reconcile the resulting item amounts to the saved invoice total to the cent.
- Exclude refunded items from active paid sales and show refund adjustments separately so they are not silently lost or deducted twice.
- Keep credit used separate from new money received. Pending verification and exceptional payment records must be identified rather than presented as confirmed bank income.
- Keep SGD and AUD totals separate. Attribute sales to the invoice's recorded branch, not the student's current branch.
- A fully paid invoice with several payment dates must not appear at its full value in every payment month. For products, competitions and seminars, allocate its paid item values across its non-rejected payments proportionally, with deterministic cent rounding and a cap at the invoice's value. Earlier instalments become eligible only once the invoice is fully paid.
- Flag missing coverage, uncertain grading links or inconsistent totals for review rather than assigning guessed dates or amounts.

## 2. Apply reporting-month rules
### Classes
Use the saved class coverage and term to identify which paid weeks belong to each item. Preserve split-class products as separate rows.

Proposed implementation of the fixed four-week rule:
- Divide a term's covered teaching weeks into monthly blocks: weeks 1–4 in its first reporting month, 5–8 in the second, 9–12 in the third.
- Anchor the first reporting month to the term's start month. A later-starting paid line occupies its saved positions within those blocks; it does not restart from week 1.
- A 12-week fully paid term therefore contributes four weeks to each of three months. A 10-week term contributes 4, 4 and 2, without inventing another two paid weeks.
- Calculate the month's amount from the saved discounted class value per covered week. Do not charge or report a fifth week merely because the calendar has five teaching weeks.
- Two products spanning one term retain their own covered weeks and rates; never report both as covering the full month.
- Use coverage and configured term breaks, not attendance marks, to determine purchased weeks. Flag legacy lines whose coverage cannot be determined safely.

### Grading
Resolve each invoiced grading item to its linked grading slot and actual held date. Assign its paid value to the next calendar month, including December → January. Use the actual slot date, not its term number or invoice date. Do not guess a slot from a similar student name or silently use the payment date when the link is missing.

### Products, competitions and seminars
Use the saved payment date and include only the selected period's allocated payment share for eligible fully paid invoices. Keep competition category fees and the single coaching fee visible without duplicating coaching per selected category.

### Date filter behaviour
- Start/end dates are inclusive, displayed as DD/MM/YYYY; default to the current month.
- Product, competition and seminar payment shares use the exact selected dates.
- Classes and grading use reporting months touched by the selected range. Display a clear note that their amounts are monthly, not daily prorations.
- Offer current-month and previous-month shortcuts and prevent an end date earlier than the start date.

## 3. Add the cascading report screen
Place **Report** beside **Finance**, visible only to the all-branch password.

```text
Report
  Start date | End date | Branch | Apply
  Paid sales totals, separated by currency

  Products
    Product name / variant
      Student | Invoice | Branch | Payment date | Quantity | Amount
  Classes
    Class product
      Student | Invoice | Branch | Reporting month | Paid weeks | Amount
  Grading
    Grading slot / date
      Grading product
        Student | Invoice | Held date | Reporting month | Amount
  Competitions
    Competition event
      Category / coaching item
        Student | Invoice | Payment date | Amount
  Seminars
    Seminar event
      Item
        Student | Invoice | Payment date | Amount
```

- Show category and item subtotals, invoice counts and meaningful quantities; distinguish product units from class weeks.
- Use clickable student names and invoice numbers with the existing detail windows.
- Include zero-sales catalogue items in the relevant groups so all items remain discoverable, with a **Hide zero totals** option. Keep historical sold items visible even if now inactive.
- Show loading, empty, error and review-required states.
- Keep the compact staff-page design on desktop and phone, keyboard-operable expand/collapse controls and no decorative animations. Preserve loading animations.
- Do not add editing, exports or changes to /hello.

## 4. Technical details
The staff page currently has an all-branch-only Finance tab. Saved invoice items contain quantities, tax and coverage metadata; payments have a payment date, and grading slots have a held date. Existing table policies protect signed-in reads, so password-only reporting must use an explicitly gated read function rather than widening table access.

- Add report read functions through a migration, checking the supplied password resolves to the all-branch scope before returning either totals or details. Use SECURITY DEFINER with a fixed search path and explicit execution grants; revoke direct access to internal helpers.
- Reuse the existing Supabase client and record-link components. Add the report inside the current staff-list structure.
- No new transaction tables or financial columns are planned. Derive the report from saved records.
- Share one eligible-item calculation between summary totals and paginated detail reads. Aggregate and filter on the server; do not fetch every invoice or make one request per student or branch.
- Fetch category/item summaries once; load bounded detail pages only when expanded. Use stable pagination and accurate full-result totals beyond the 1,000-row response limit.
- Store report dates, branch and search in the URL. Cache reads by all report filters and clear protected report data when the staff session locks.
- Verify query plans and timings; add only indexes shown necessary by measurement.
- Class reporting is separate from attendance/payment eligibility. Do not alter existing term-coverage functions or grading eligibility to implement monthly reporting.

## 5. Verification
Keep small calculation tests and rollback-only database trials covering:
- Fully paid versus partial, unpaid, draft, cancelled and rejected-payment cases.
- Four-week monthly allocation for 12-week and 10-week terms, a five-teaching-week month, late joiners, term breaks and split-class products.
- December grading paid in November reporting in January, another grading month, and missing-slot review handling.
- Product, competition and seminar payments at both date boundaries; instalments across months without duplicated totals.
- Discounts, mixed GST modes, refunds, credit-funded invoices, overpayments and cent rounding.
- Separate currencies and historical branch attribution.
- All-branch access succeeds; branch passwords, missing passwords and direct unauthorised requests fail.
- Pagination beyond 1,000 records without missing or inflated summary totals.

Check the running report on desktop and phone: filters, expanded rows, subtotals, links, loading/error states and access restrictions. Reconcile representative report amounts with their saved invoice/payment records. Verify existing staff tabs and /hello remain unchanged.

## Scope boundary
This report deliberately shifts class and grading revenue into reporting months. Label the totals accordingly rather than implying they equal cash deposited that month. No existing financial history is changed, and no unlinked or ambiguous payment is silently turned into a fully paid sale.
