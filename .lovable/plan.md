# "Open in /hello" icon on the Students list

## What staff see
- A new icon (external-link style, tooltip "Open /hello as this student") beside the existing invoice and edit icons on each student row in /access → Students.
- Clicking it opens /hello in a new browser tab, already signed in as that student, straight to their menu (Pay Term Fees, invoices, grading, etc.). No name, branch or birth date to type.
- Staff can only open students in branches their password covers; the all-branch password and superadmin can open any student.
- The link works once and expires after 10 minutes, so a copied or shared link can't be reused to see a family's details.
- Everything inside /hello works as it does for the family (payments, proof uploads, grading, profile). Each use is logged with the staff password's branch, so it can be reviewed.

## Technical details
- New table `hello_staff_links` (token hash, student_id, branch_id, session_id, created_by_scope, expires_at, used_at); service-role/definer access only, no direct client grants beyond what the functions need.
- `access_hello_login_link(p_password, p_student_id)` (SECURITY DEFINER): checks `_access_scope` covers the student's home or extra branch, creates a `public_chat_sessions` row already matched to the student (same fields the identify step stores), creates a random token valid 10 minutes, logs to `public_chat_events` (`staff_login_link`), returns the token.
- `hello_redeem_staff_link(p_token)` (SECURITY DEFINER, callable by visitors): validates unused/unexpired, marks used, returns session_id plus the same student fields as `match_student_by_identity`.
- `StudentsTab.tsx`: icon button calls the first function with the current /access password, then `window.open('/hello?staff=<token>', '_blank', 'noopener')`; error toast if refused.
- `PublicHelloChat.tsx`: on load with `?staff=`, redeem the token, set session, matched student and branch, remove the token from the address bar, and go to the matched menu; show "Link expired, please open again from /access" on failure. Normal identify flow unchanged.
- Add an AGENTS.md rule for staff /hello links.
