# Rename 2027 terms to "Term N 2027"

The 20 terms of 2027 I added earlier were named after each branch (e.g. "Balmoral"), so the Term/Slot dropdown shows "Balmoral" four times. Rename them to match the 2026 style:

- Term 1 2027, Term 2 2027, Term 3 2027, Term 4 2027

This applies to Balmoral, Jurong West, Kembangan, Yishun and Bukit Merah. Dates stay the same.

## Technical details
- Update `term_calendars.name` = 'Term ' || term_number || ' 2027' where year = 2027 and name is a branch name.
- Check with a query that no 2027 term is still named after a branch.
