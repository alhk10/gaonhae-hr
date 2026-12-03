# "Open in /hello" icon on the Students list (pre-fill only)

## What staff see
- A new icon (tooltip "Open /hello for this student") beside the existing invoice and edit icons on each student row in /access → Students.
- Clicking it opens /hello in a new browser tab with first name, last name, branch and date of birth already filled in.
- Nothing is signed in automatically: staff still press the usual continue button, and /hello runs its normal identity check.
- After the page reads the details, it clears them from the address bar so they don't stay in browser history.

## Technical details
- `src/components/grading-list/StudentsTab.tsx`: add an icon button (lucide `ExternalLink`) that calls `window.open('/hello?first=..&last=..&dob=YYYY-MM-DD&branch=<id>', '_blank', 'noopener')` using the row's student fields.
- `src/pages/public/PublicHelloChat.tsx`: on first load, read those query values into the identify form state (first/last name, DOB month/day/year, branch, bypassing the local-branch filter for that branch), then `history.replaceState` to `/hello` without the query. No new database functions, and the existing identify flow is unchanged.
