# Bulk fee update: account for GST

## Problem
Singapore fees today are charged with GST added on top. From 2027 Term 1 the fees you type already include GST. The table compares the new fee with the current fee before GST, so a new fee of $60 against a current $55 looks like +$5, but parents pay $59.95 today (55 + 9% GST). The real increase is only $0.05.

## Changes
- Current weekly, Current 4 wks and Current 12 wks show what parents pay today, including GST. Each one has a small "before GST" amount under it for Singapore rows.
- New 4 wks and New 12 wks stay as typed, since they already include GST, with a note showing "incl. GST".
- Change compares the new fee with the current fee including GST.
- "Copy current to blanks" copies the current fee including GST, so saving it keeps what parents pay the same.
- "Apply % to blanks" raises the current fee including GST.
- Australia rows already include GST, so they don't change.
- Column headers and the description at the top say "incl. GST".

## Technical details
- In `BulkTermPriceDialog.tsx`, load each product's `tax_rate`. For Singapore rows, current inclusive = current × (1 + rate/100), rounded up to the cent with `taxRound`. Australia stays as is.
- Use the inclusive value for the display columns, the Change column, copy and %. The save format stays the same (the inclusive weekly price for 2027 Term 1).
