# 2027 Term 1 end date: 26/03/2027 for all Singapore branches

Assumption: "26 Jan" means 26/03/2027 (the term starts 02/01/2027 and runs 12 weeks; Balmoral already ends 26/03/2027).

## What I found
- Balmoral: 02/01/2027 – 26/03/2027 (already updated).
- Bukit Merah, Jurong West, Kembangan, Yishun: still end 25/03/2027.
- 3 class lines (2 Balmoral, 1 Kembangan) still store paid weeks ending 25/03/2027.
- Your screenshot's invoice shows "02/01/2027 - 25/03/2027", the old date.

## Changes
1. Set end date to 26/03/2027 for Bukit Merah, Jurong West, Kembangan and Yishun 2027 Term 1 (still 12 weeks).
2. Move the 3 class lines' stored paid-weeks end from 25/03/2027 to 26/03/2027, so they stay "fully paid".
3. Check the invoice line text: where the term dates are saved in the line, update them; where they are read live from the term, they fix themselves.
4. Re-check afterwards: term list in /access, School Fees paid status, /hello term fee cards, the screenshot's invoice PDF, and 2027 Term 1 public holidays/breaks still falling inside the term.

## Technical details
- `UPDATE term_calendars SET end_date='2027-03-26'` for the 4 term ids; `invoice_items.metadata.coverage_end` '2027-03-25' → '2027-03-26' for 2027 Term 1 lines; search `invoice_items.description` and `metadata` for '25/03/2027' / '2027-03-25'; verify `_term_coverage` / `student_term_coverage` results before and after.
