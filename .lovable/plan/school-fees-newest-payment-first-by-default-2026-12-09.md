# School Fees: newest payment first by default

## What changes
- The School Fees list opens sorted by **payment date, newest first** for everyone.
- The "Sort" button still switches to invoice date and back; that choice is remembered on the same device for that session's later visits, but the starting default becomes payment date.
- Rows with no payment date yet (e.g. a /hello submission still being checked) use when they were submitted, so new submissions also appear at the top.

## Technical details
- `src/components/grading-list/SchoolFeesTab.tsx`: initial `sortBy` becomes `'payment'` unless `localStorage.school_fees_sort === 'invoice'`; reset the stored key once (new key `school_fees_sort_v2`) so devices that saved "invoice" earlier also start on payment date.
- Sorting is already descending (`t(b) - t(a)`), so no change to direction.
