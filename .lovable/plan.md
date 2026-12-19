# Upgrade the project to TanStack Start, then add the Android approvals app

## Goal
Prepare this project so a native Android app for superadmin approvals can be added here. This plan covers the upgrade only; the Android app is planned and built on your next message once the upgrade is complete.

## What you will see
1. An upgrade approval card appears; approving it starts the upgrade.
2. The web app keeps working as it does today: the same pages, addresses, sign-in, /access passwords, /hello, invoices, payments and reports.
3. No student, invoice, payment or approval record is changed.
4. A short summary of what was found in the project is posted before the changes begin, and a completion report at the end.
5. If anything looks wrong afterwards, the whole upgrade can be undone by reverting that message in the chat history.

## Steps
1. Confirm the project is eligible and currently builds without errors. If it does not, stop without changing anything and report the first error.
2. Scan the project: pages, sign-in protection, installable-app settings, analytics and page titles, design colours, and background functions.
3. Replace the app framework files and carry over the existing design colours and styles.
4. Recreate every page at the same address, keeping every sign-in and superadmin protection exactly as it is today, and verify mechanically that no protected page became public.
5. Carry over page titles, icons, tracking and start-up settings.
6. Keep background functions with fixed outside callers (bank email sync, payment-proof scanning, scheduled reminders) where they are; move only those that are safe to move.
7. Rebuild, type-check and run the existing tests; fix what the upgrade exposes.
8. Check key pages in the running app: superadmin dashboard, /access, /hello and a public invoice.
9. Switch publishing to the new setup and record the upgrade as complete.

## After the upgrade (next message)
Plan the Android approvals app for the superadmin:
- One approval card per page with all relevant details.
- Swipe right for the next approval card.
- Clickable student name and invoice number.
- Same approval rules and permissions as the existing Approval Requests area.

## Technical details
- Follows the built-in `migrate-to-tanstack` procedure: `start_migration`, preflight `bun run build`, project scan, scaffold swap, `package.json` merge, entry-point removal, PWA handling, route generation under `src/routes/` with an auth-wrapper inventory and coverage verification, `react-router-dom` imports routed through `src/lib/router-compat.tsx`, SSR guards for browser globals, edge-function classification (default: leave on Supabase when a trigger, cron, webhook or external caller exists), clean reinstall, build and `tsgo --noEmit` gates, `.lovable/project.json` write, `record_migration_complete`.
- Tailwind theme tokens from `src/index.css` are re-applied in `src/styles.css` and recorded in `.lovable/migrate-to-tanstack/theme-port.json`; Tailwind v4 class changes are swept.
- Database, RLS, RPCs and `supabase/migrations` are untouched.
- Hard stops only: red preflight build, auth-wrapper verification failure, metadata read-back mismatch, or time running out (resumable with "continue the migration").

## Notes
- The upgrade uses credits and is a large change across the whole project.
- Publishing the upgraded web app remains your decision.
