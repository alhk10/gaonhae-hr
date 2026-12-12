# /access tabs
- Shared `/access` staff-list presentation uses an `.access-list-shell` container and `.access-list-table` field markers, so rows flow into labelled two-line layouts based on available list width without changing actions or queries.
- Attendance term arrows use the full branch calendar from attendance settings and jump to adjacent term start dates; week-scoped terms cannot navigate across term breaks.
- Students tab and Attendance payment badges come from `src/utils/paymentBadges.ts` plus `access_student_invoice_dues` (term invoice date, other unpaid total/oldest), so both pages show identical wording and red/amber/green ageing.
- /access Membership tab reads `access_membership_payments`; membership badges (Students, Attendance) show only when `access_memberships_list.invoice_status` is paid/verified (`membershipIsPaid`).
- Grading lines join entries only in SQL `_hello_link_grading_item` (all invoice sources; slot via `_grading_resolve_slot`, repeats via `_grading_line_duplicate_of`); unjoined live lines still list in `get_public_grading_list`, so paid students are never hidden.
