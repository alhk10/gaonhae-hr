# Category-based competition coaching fees

## Agreed rule

Charge one coaching fee per participant registration: the highest coaching price among the selected categories, not the sum.

| Selected categories | Coaching before GST |
| --- | ---: |
| Kyukpa only | $60 |
| Individual Poomsae only | $120 |
| Individual Kyorugi only | $120 |
| Mixed pair only | $120 |
| Any combination of the three $120 categories | $120 |
| Any $120 category together with Kyukpa | $120 |

Category entry fees remain separate. Keep each competition’s existing GST-included or GST-added setting.

## Current findings

- Competition settings and the shared registration form currently use one event-wide coaching amount.
- The saved 2027 Waychamp competition has a $120 compulsory coaching fee, GST added on top, and three categories: Individual Poomsae $100, Individual Kyorugi $100 and Mix Pair $90.
- Kyukpa appears at $30 in the supplied screenshot, but is not in the saved Waychamp category list returned during this review. Add it at the screenshot’s $30 entry fee while assigning its separate $60 coaching rate.
- The submission function currently accepts the coaching amount and total supplied by the registration form. The new calculation must be validated on the server as well as displayed to parents.

## Recommended approach

Use a coaching price on each category rather than separate fee groups. With the confirmed highest-fee rule, this is simpler to maintain and makes each category’s entry and coaching prices visible together.

### 1. Extend competition settings

- Offer two coaching pricing modes: existing flat fee, and highest selected category fee.
- In category-based mode, show Entry fee and Coaching fee for every category. Other add-ons do not affect coaching.
- Set Waychamp to category-based mode: $120 for Individual Poomsae, Individual Kyorugi and Mix Pair; $60 for Kyukpa.
- Show an explanation: “Only the highest coaching fee among selected categories is charged.”
- Retain the coaching label and compulsory setting; require at least one category for category-based registrations.
- Preserve the selected mode and category coaching prices when editing or copying a competition.
- Keep other competitions in their existing flat-fee mode; do not change their fees.

### 2. Update parent registration and checkout

- Use the same calculation in /comps and /hello through the shared competition registration form.
- Recalculate immediately when categories are selected or removed.
- Show selected entry fees, one Coaching Fee, GST where applicable, and the total.
- Selecting Kyukpa alongside a $120 category must not add another $60.
- Preserve credit application, payment proof requirements and compulsory coaching behaviour. Optional coaching remains optional where configured.

### 3. Validate and save consistently

- Calculate allowed category prices, highest coaching fee and final total from saved settings on the server.
- Reject unknown or repeated categories and altered prices. If settings change during checkout, require the parent to review the updated total before submitting again.
- Save the selected categories and charged amounts as the submission’s price snapshot.
- Trace invoice creation, corrections, receipts, PDF output and competition lists so each continues to show exactly one coaching charge and agrees with the saved total.
- Preserve existing duplicate-submission safeguards, verification and staff access rules.
- Do not reprice existing submissions, invoices or completed payments.

### 4. Verify affected workflows

- Test every example in the table, including removing the last $120 category so Kyukpa returns to $60.
- Verify GST-exclusive and GST-inclusive calculations, cent rounding and credit application.
- Test server rejection of altered coaching fees, repeated categories and stale checkout prices.
- Test save, reopen and copy of settings, plus an unchanged flat-fee competition.
- Check desktop and phone registration, submission-to-invoice totals and PDF/receipt breakdowns using test records or rolled-back database trials, without creating real payments.

## Technical details

- Add a backward-compatible pricing mode to competition_events; extend category entries in extra_lines with a stable category key and coaching_amount. Reuse existing entry-fee fields.
- Keep the existing event-wide coaching amount for flat-fee competitions. Null/missing category coaching prices are not silently interpreted as free in category-based mode.
- Update event read/save functions and service mappings to preserve the new fields, with authorised settings writes and validation of nonnegative cent-precision prices.
- Add a shared frontend highest-fee helper and its tests; implement matching server calculation in submit_competition_payment and audit any alternate submission/edit paths before changing them.
- Use stable category keys for selection and validation rather than relying on mutable labels or array positions. Existing submissions retain their saved labels and amounts.
- Reuse the existing single coaching_amount field on submissions for the resulting highest fee; no additional coaching invoice line or fee-group table is needed.

## Scope

This changes competition coaching pricing only. Entry fees other than the screenshot’s Kyukpa addition, tax policies, unrelated products and historical financial records remain unchanged.
