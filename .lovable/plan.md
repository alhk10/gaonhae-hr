# Simplify `/hello` competition coaching fees

## Confirmed current state
- The coaching choices currently appear above Categories and Other event options.
- Both choices use the same configured coaching label, followed by category descriptions and the sentence “Automatically selected and compulsory. Only the highest coaching fee is charged.”
- Each event category also repeats “Coaching fee: $… · highest fee only”, and the guidance below the events repeats the highest-fee rule.
- The form is currently rendered from `/hello`; its automatic selection and highest-fee calculations are shared with submission validation.

## Changes
1. Move the coaching-fee section below all event options, including Categories and Other.
2. Rename the Kyukpa rate to **Kyukpa Coaching Fee** and the rate for Individual Poomsae, Individual Kyorugi and Mixed Pair to **Standard Coaching Fee**. Keep the configured amounts and checked states unchanged.
3. Remove the category descriptions beneath the coaching choices, the “Automatically selected and compulsory…” explanation, every per-category “Coaching fee: $… · highest fee only” line, and the repeated highest-fee explanation below the events.
4. Keep concise event-selection guidance and the required marker. Preserve locked automatic selection: Kyukpa alone selects its fee, any standard category selects the standard fee, and combined selections still charge only the standard fee.

## Technical details
- Update the presentation in `src/components/public/CompetitionRegistrationForm.tsx`.
- Derive the displayed coaching names from their associated categories rather than hardcoding fee amounts, so administrator-configured prices remain flexible.
- Keep `competitionCoachingQuote`, submitted values, GST, invoice lines, server validation and existing registrations unchanged.
- No database or competition-settings changes.

## Verification
- Extend the coaching tests to cover the two display names without changing the pricing assertions.
- Check `/hello` with Kyukpa only, Individual Poomsae only, Kyukpa plus a standard category, and all categories selected.
- Confirm coaching appears below the events, the requested descriptions are absent, the correct option remains locked and checked, and totals are unchanged.
- Exercise desktop and mobile layouts with simulated records, then review the latest build checks.
