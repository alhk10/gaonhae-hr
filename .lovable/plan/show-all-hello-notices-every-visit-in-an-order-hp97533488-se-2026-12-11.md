# Show all /hello notices every visit, in an order Hp97533488 sets

## What changes
- Every time a student opens /hello and is recognised, all active notices for their branch pop up, one after another, in the set order — even ones they closed before.
- Closing a notice moves to the next; after the last one, the usual popups follow (Unpaid Invoice, School Fees, Grading, Profile).
- In /access Notices (Hp97533488 only), each notice gets up/down arrows to change its position. The list shows notices in that order, and /hello uses the same order.
- New notices go to the top of the list by default.

## Technical details
- Add `sort_order integer` to `notices`; backfill from current `created_at DESC` order.
- New RPC `access_notice_reorder(p_password, p_ids uuid[])`, gated like the other `access_notice_*` functions (all-branch password), rewrites `sort_order` to match the given order.
- `access_notices_list` and `get_public_notices` order by `sort_order, created_at DESC`; `access_notice_upsert` puts new notices first.
- `HelloNoticesPopup.tsx`: drop the localStorage "seen" list; keep an in-memory index that resets each visit and steps through all notices.
- `AccessNoticesTab.tsx`: up/down buttons calling the reorder RPC, then refresh the list.
