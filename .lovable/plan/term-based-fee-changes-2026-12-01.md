# Term-based fee changes

## Goal
Staff set a new price on a product (or branch price) with a "New price from term" (e.g. 2027 Term 1). Invoices for that term or later use the new price; earlier terms keep the old one.

## What staff will see
- Products & Inventory, product edit: a "Scheduled price changes" section. Add row: term name (2027 Term 1 …), new price, optional branch (blank = all branches). Shows current price and upcoming change.
- Product list: small "New price from 2027 Term 1" badge when a change is scheduled.
- Create/Edit Invoice, Pay School Fees and /hello checkout: when a class line's term is picked, its price comes from the latest change whose term starts on or before that term. Changing the term updates the price (unless staff already overrode it).
- Only superadmin / all-branch password can add or remove scheduled changes.

## Technical details
- New table `product_term_prices` (product_id, branch_id nullable, from_term_label e.g. "2027 Term 1" resolved to start date per branch via `term_calendars` year+term_number, price, tax fields, created_by). Grants + RLS; writes via gated SECURITY DEFINER RPC.
- SQL helper `_product_price_for_term(product, branch, term_id)` returning effective price; fallback order: branch term price > all-branch term price > existing `price_rules` > `products.base_price`.
- Frontend helper `resolveTermPrice` in `src/utils` mirrored to SQL, used in `InvoiceDialog.tsx`, `PaySchoolFeesDialog.tsx`, `invoiceService.ts`, /hello catalogue; weekly and Ad-Hoc prices both resolved per term so one-week Ad-Hoc rule still works.
- `_hello_allowed_discounts` / /hello amount checks use the term price.
- Existing invoices untouched. Unit tests for: before/at/after change term, branch vs all-branch precedence.
