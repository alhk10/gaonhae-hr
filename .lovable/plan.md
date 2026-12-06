# Sort School Fees by invoice date or payment date

## What you'll see
- A toggle button next to the status filter on /access → School Fees: **Sort: Invoice date** ⇄ **Sort: Payment date**. Newest first in both modes.
- The Date column changes to match: invoice date and time, or payment date and time. Rows that have no payment yet go to the bottom when sorting by payment date and show "—".
- Your choice is remembered on this device.

## Technical details
- Checked: the School Fees list (`_school_fees_list_all`, via `get_public_school_fees_list`) only returns one `created_at` (the invoice or /hello submission time). It doesn't return a payment time.
- Migration: add `invoice_date` (invoice `created_at`) and `payment_date` (the chosen payment's `created_at`; for /hello submissions, the submission time) to `_school_fees_list_all` and its wrapper. Filtering and access checks stay the same.
- `SchoolFeesTab.tsx` + `schoolFeesSubmissionService.ts`: new fields, client-side sort toggle, date column follows the mode, setting stored in localStorage.
