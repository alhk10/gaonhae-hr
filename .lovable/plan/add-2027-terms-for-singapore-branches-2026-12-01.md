# Add 2027 terms for Singapore branches

Add 20 term calendar entries (4 terms × 5 branches): Balmoral, Jurong West, Kembangan, Yishun, Bukit Merah. No 2027 terms exist yet.

| Term | Start | End | Weeks |
|---|---|---|---|
| Term 1 | 02/01/2027 | 25/03/2027 | 12 |
| Term 2 | 03/04/2027 | 25/06/2027 | 12 |
| Term 3 | 03/07/2027 | 24/09/2027 | 12 |
| Term 4 | 28/09/2027 | 17/12/2027 | 12 |

Each entry copies the 2026 setup: active, 7 grace days, named after the branch.

## Technical details
- Insert into `term_calendars` (branch_id `balmoral`, `jurong-west`, `kembangan`, `yishun`, `bukit-merah`), year 2027, term_number 1–4, total_weeks 12, grace_days 7, is_active true.
- Check afterwards with a query that all 20 rows exist with the right dates.
- No code changes.
