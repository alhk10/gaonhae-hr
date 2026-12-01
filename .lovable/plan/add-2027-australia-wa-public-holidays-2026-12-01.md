# Add 2027 Australia (WA) public holidays

There are no Australian public holidays in the app yet. Add these 14 for 2027. They apply to all Australian branches.

| Date | Holiday |
|---|---|
| 01/01/2027 | New Year's Day |
| 26/01/2027 | Australia Day |
| 01/03/2027 | Labour Day |
| 26/03/2027 | Good Friday |
| 28/03/2027 | Easter Sunday |
| 29/03/2027 | Easter Monday |
| 25/04/2027 | Anzac Day |
| 26/04/2027 | Anzac Day (additional holiday) |
| 07/06/2027 | WA Day |
| 27/09/2027 | King's Birthday |
| 25/12/2027 | Christmas Day |
| 26/12/2027 | Boxing Day |
| 27/12/2027 | Christmas Day (additional holiday) |
| 28/12/2027 | Boxing Day (additional holiday) |

Holidays that fall on a Monday (01/03, 29/03, 26/04, 07/06, 27/09, 27/12) are marked as Monday holidays, the same way as for Singapore.

## Technical details
- Insert into `public_holidays` with country 'Australia' (matching `branches.country`), year 2027, and `is_monday_holiday` set from the weekday.
- Afterwards, check with a query that all 14 rows exist.
