# GST included / excluded toggle for competitions

## What changes
- In Competition settings (the event edit panel), add a **GST included / GST excluded** switch next to the price fields.
  - **GST included**: amounts entered are the final price; the registration form shows the GST portion inside the total (e.g. S$100 = S$91.74 + S$8.26 GST).
  - **GST excluded**: GST (SG 9%, AU 10%) is added on top, as the form does today.
- **New competitions default to GST included.** Duplicated competitions copy the source event's setting.
- **Existing competitions are set to GST excluded**, so their prices and past registrations stay exactly as they are now.
- The helper text under the Coaching line changes with the switch ("Amount includes GST" / "GST is added on top"), replacing the current text "no GST is added", which doesn't match what the form actually charges.
- The event list card shows a small "incl. GST" / "+GST" tag beside the price.

## Where it applies
- The /comps and /hello competition registration form: line amounts, Subtotal, GST and Total.
- The saved submission amounts (coaching, extras, gst_amount, total), so the proof-scan auto-verify (exact to the cent) and auto-invoicing match what the parent paid.
- The competition auto-invoice: lines are created GST-inclusive or exclusive to match the event, so the invoice total equals the form total with no 1-cent drift.

## Technical details
- Migration: `competition_events.gst_inclusive boolean not null default true`; `update competition_events set gst_inclusive = false` for existing rows.
- `CompetitionEventsSettingsDialog.tsx`: switch bound to `gst_inclusive`; new event state defaults to `true`; duplicate copies it.
- `CompetitionRegistrationForm.tsx`: when inclusive, total = round(sum of entered amounts, 2), gst = total − round(total / (1 + rate), 2) (same anchor-the-total rule used for /hello invoices); line amounts are stored as entered. Exclusive path unchanged.
- Competition auto-invoice trigger/function: read `gst_inclusive` and set the invoice tax mode accordingly, anchoring the total to the submission total.
- Tests in `src/utils/invoiceTotals.test.ts`-style for the inclusive calculation (S$100 SG → 91.74 + 8.26; A$50 AU → 45.45 + 4.55).
