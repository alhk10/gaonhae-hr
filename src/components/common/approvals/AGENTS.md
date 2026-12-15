# Approvals and notifications
- Notifications omit auto-verified payments that pass SQL `_auto_payment_tallies` (invoice fully paid, scan = paid, not a duplicate transfer); `notifications_list` applies it, so the rule is never re-derived in the browser.
