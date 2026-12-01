# Add 2027 Singapore public holidays

Add 12 holidays for Singapore (all Singapore branches use them). No 2027 Singapore holidays exist yet.

| Date | Holiday |
|---|---|
| 01/01/2027 | New Year's Day |
| 06/02/2027 | CNY Day 1 |
| 07/02/2027 | CNY Day 2 |
| 08/02/2027 | Public Holiday (in lieu of Sunday) |
| 10/03/2027 | Hari Raya Puasa |
| 26/03/2027 | Good Friday |
| 01/05/2027 | Labour Day |
| 17/05/2027 | Hari Raya Haji |
| 20/05/2027 | Vesak Day |
| 09/08/2027 | National Day |
| 28/10/2027 | Deepavali |
| 25/12/2027 | Christmas Day |

Holidays that fall on a Monday (08/02, 17/05, 09/08) are marked as Monday holidays, the same as in 2025 and 2026.

## Technical details
- Insert into `public_holidays` with country 'Singapore', year 2027, and `is_monday_holiday` true for Monday dates.
- Afterwards, check with a query that all 12 rows exist.
