# Notices tab in /access (Hp97533488 only)

## What you get
- A new **Notices** tab in /access, visible only when signed in with Hp97533488.
- List of all notices (newest first) with branch chips, active/disabled badge, delete date; Edit, Disable/Enable, Delete.
- **Add Notice** dialog, same fields as today (subject, image, content, attachment, link, delete-on date) plus:
  - **Branches**: "All branches" switch, or tick one or more branches.
  - **Link to product/service (optional)**: leave empty for an information-only notice, or pick from a searchable list of active products (classes, grading, uniforms & guards, limited edition, competitions). Optional variant (colour/size) and amount (defaults to the product price for the first selected branch).
- Families see the notice on login (student portal and /hello) only for their branch; notices without a product show no button; a linked product shows an **Order / Pay** button that uses the normal payment flow and creates the invoice as today.

## Steps
1. Database: password-gated functions `access_notices_list`, `access_notice_upsert`, `access_notice_set_active`, `access_notice_delete` (all-branch password only). Notice images/attachments upload through the same gate.
2. /hello: load active notices for the recognised student's branch and show them in the chat with the product button.
3. Build the tab and dialog in /access, reusing the existing notice editor pieces; dates shown DD/MM/YYYY.
4. Check: create a notice for Yishun only with a linked product, confirm it shows for a Yishun student and not a Balmoral one, then delete it.

## Technical details
- Reuse `notices.target_branches` (null = all), `payment_product_id`, `payment_variant`, `payment_amount`, `link`, `delete_on`; no new columns.
- New `src/components/access/AccessNoticesTab.tsx`; tab added in `PublicGradingList.tsx` behind the all-branch scope.
- Storage uploads via an edge function or signed-upload RPC, since password sessions have no storage write access.
