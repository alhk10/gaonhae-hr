# Membership private lessons on invoices

## What I found
- No 2027 memberships have been sold yet, so no live invoice needs fixing.
- When a membership is added to an invoice, the system already records it with its private-lesson count and expiry date (Silver: end of the student's first 2027 term, Gold: end of their second term, Platinum: 31/12/2027).
- The invoice line shows only the product name, e.g. "2027 Silver Membership". It doesn't mention private lessons or when they expire.
- Refunding a membership line, or cancelling a membership invoice, leaves the membership and its private lessons in place. Only fully deleting the line removes them.

## What changes
- Membership lines show the bundled lessons and their expiry on every invoice: /hello, /access, staff invoices and the PDF. For example: "2027 Silver Membership — includes 1 private lesson, expires 25/03/2027". Basic stays "2027 Basic Membership — no private lessons".
- The expiry is fixed when the line is added, using the same rule as the membership record, so both always match.
- Refunding the membership line, or deleting or cancelling its invoice, removes the membership and any private lessons not yet used. That makes the student eligible for the membership prompt again.
- If any private lessons were already used, the refund is still allowed, and staff get a message saying how many were used.

## Checks (run once, then undone, with no lasting data changes)
For each tier, and each way a membership can be added (the /hello popup after Term 1, /hello paying an invoice, /hello paying for a term, a staff-created invoice), on a Yishun test student:
1. The membership record exists with the right lesson count (0/1/2/4) and expiry (Yishun: 25/03/2027, 25/06/2027, 31/12/2027).
2. The invoice line text shows the same count and expiry, and the invoice total includes the membership price.
3. Refunding or deleting the line removes the record. Not paying in /hello removes both the line and the record.
4. A second membership in the same year is refused.

## Technical details
- New BEFORE INSERT trigger on `invoice_items` for membership products: computes `valid_to` with the same logic as `_membership_from_item` (moved into a shared `_membership_valid_to(branch, year, rule, from)`), sets `metadata.private_lessons` and `metadata.private_lessons_expire`, and appends the lesson and expiry text to `description` (DD/MM/YYYY).
- `_membership_from_item` calls `_membership_valid_to` so the record and the line match.
- `_refund_line_item` and `_delete_invoice_with_refund` (and the invoice cancel path) delete the related `student_memberships` row and raise a notice when `private_lessons_used > 0`.
- Checks run inside a transaction that is rolled back (BEGIN … ROLLBACK), plus one UI check that the line text appears in the /hello invoice view and the PDF.
