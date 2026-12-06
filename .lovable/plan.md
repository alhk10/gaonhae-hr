# Hide grading fee overrides once marked seen

## What changes
- In the Grading fee overrides list (on the /access Summary for Hp97533488, and on the Superadmin Dashboard), an override disappears as soon as it is marked seen. Only new ones stay listed.
- /access gets a **Mark seen** button on each override, so Hp97533488 can clear them (it already exists on the Superadmin Dashboard).
- When nothing is left, the list says "No new overrides."
- The overrides you're seeing now (shown faded) are already marked seen, so they'll go away straight away.
- Nothing is deleted: the history of every override is kept.

## Technical details
- `src/components/common/GradingOverridesList.tsx`: filter out rows with `seen_at`; show Mark seen in `access` mode too, using the existing `access_grading_override_mark_seen` RPC; drop the 14-day cutoff, keep removing duplicates per student and term.
