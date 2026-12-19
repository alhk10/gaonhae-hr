# Superadmin Approvals phone app (Android)

## What you get
A phone app for the superadmin that shows every waiting approval as one full-screen card, one at a time.

- Sign in with the same superadmin email and password as the website. Any other account is refused.
- One card per request, showing everything needed to decide without opening another screen:
  who asked, branch, date and time, what is being requested, amounts (invoice total, paid, balance, difference), before-and-after details for adjustments, notes, and the payment proof image where there is one.
- Swipe right for the next card, swipe left for the previous one. A counter shows the position, for example "3 of 12".
- Student name and invoice number on every card are tappable. They open a read-only student summary or invoice summary (items, payments, balance) and return to the same card.
- Approve and Reject (or the request's own choices, such as "Credit" or "Pay another invoice") at the bottom of the card, each with a confirmation prompt. Reject asks for a reason where the website does.
- After a decision the card leaves the deck and the next one appears.
- Filter chips at the top: All, Students, Staff, Invoices, Payments, Submissions, Messages, Notifications, Inventory, the same groups as the website.
- Pull down to refresh; the deck also refreshes when the app returns to the foreground.
- Clear loading, empty ("Nothing is waiting for approval"), offline and error states. Dates as DD/MM/YYYY.

## What it covers
The same 25 lists that sit inside Approval Requests on the superadmin dashboard today, in the same order and with the same rules, so nothing appears twice and nothing is decided differently:

- Students: registrations, withdrawals, merges, trial requests
- Staff: claims, leave, slot booking edits
- Invoices: discounts, adjust / cancel requests, overpayments, invoice deletions
- Payments: shortages, payment verification, payment deletions
- Submissions: failed schedules, grading / competition / seminar / guards submissions, grading deletions, submission corrections
- Messages: chat messages, unmatched /hello requests
- Notifications: grading overrides, discount overrides, general notifications (Mark as seen)
- Inventory: order approvals, stock transfers

Build order, so the app is usable early:
1. App shell, sign-in, card deck, swipe, filters, student and invoice summaries.
2. Invoices and Payments cards (the most frequent and most sensitive).
3. Students, Submissions and Staff cards.
4. Messages, Notifications and Inventory cards.

## What stays the same
- The website, /access and /hello are not changed.
- No approval rule, amount, GST or status logic changes. The app calls the same decisions the website already uses, so both always agree.
- All data stays in the existing database. Nothing is stored on the phone except the sign-in session.

## Getting it onto your phone
- While it is being built, the app runs in the preview next to the website.
- Installing it on your Android phone is done through a Lovable device build or through Google Play (Google Play needs a paid Google developer account).
- I have not confirmed that a loose APK file can be downloaded from here, so I will not promise one. I will check this as the first step of the build and tell you exactly which install route is available.
- The existing `android` folder is the separate SMS Bridge app and is left untouched.

## Technical details
- Scaffold an Expo app under `expo/`; it shares the website's data and Supabase Auth sign-in.
- Install the phone API client and the Supabase Auth binding (their install scripts), mount the update gate in the app layout.
- The phone never queries tables directly. New typed operations under `src/routes/api/public/`:
  - `listApprovals` (optional group filter, paged) returns normalised cards: kind, group, title, student id/name, invoice id/number, branch, requested by/at, detail rows, money block, before/after rows, proof image link, available actions.
  - `decideApproval` (kind, id, action, reason, extra choice) dispatches to the existing decision RPCs per kind.
  - `getStudentSummary`, `getInvoiceSummary` for the tappable links.
  - `markSeen` for notification-type cards.
- Every operation runs as the signed-in user, so row-level security applies, and first checks the caller is a superadmin; others get 403.
- Card building reuses the existing shared helpers (`invoiceAdjustmentComparison`, `approvalMoney`, `duplicatePaymentBadge`, `sharedTransfer`, date format) on the server so the wording and numbers match the website.
- Proof images are returned as short-lived signed links, never public ones.
- Tests: one per approval kind for card mapping and for the action-to-RPC dispatch; a rejection test for non-superadmin and missing token.
- Publish the website after the operations are added, before any installable build, so the installed app reaches them.
- Not verified yet: signed-in checks need a superadmin sign-in, which I do not have; decisions will be tested with rollback trials and simulated records, never on real requests.

## Optional ideas
- Push notification when a new approval arrives.
- Fingerprint or PIN lock when opening the app.
