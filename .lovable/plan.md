# Rename 2027 terms to "2027 Term N"

The 20 terms of 2027 I added earlier were named after each branch (e.g. "Balmoral"), so the Term/Slot dropdown shows "Balmoral" four times. Rename them with the year first:

- 2027 Term 1, 2027 Term 2, 2027 Term 3, 2027 Term 4

This applies to Balmoral, Jurong West, Kembangan, Yishun and Bukit Merah. Dates stay the same.

## Technical details
- Update `term_calendars.name` = '2027 Term ' || term_number where year = 2027 and name is a branch name.
- Check with a query that no 2027 term is still named after a branch.

## Optional ideas
- Rename the existing 2026 terms named "Term N 2026" to "2026 Term N" too, so every year looks the same. Some 2026 terms already use this style.
