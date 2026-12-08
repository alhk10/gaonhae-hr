# Bulk fee update: show the change for 4 and 12 weeks, and tighten the columns

## Changes
- Replace the single Change column with three: Change weekly, Change 4 wks and Change 12 wks. Each compares the new fee with the current fee including GST, in green for an increase and red for a decrease.
- Tighten the columns: give Product the most room, keep Branch narrow, and make the number columns compact and right-aligned so the table fits without wide gaps.
- Group the headers into Current (incl. GST), New (incl. GST) and Change, each covering Weekly, 4 wks and 12 wks, so the headers are shorter.

## Technical details
- Only `BulkTermPriceDialog.tsx` changes: add a two-row grouped header, a column-width layout with `whitespace-nowrap` on the number cells, and the change computed as (new − current) × weeks. Saving and the data stay the same.
