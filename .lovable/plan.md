# Bulk weekly fee update from 2027 Term 1

## What you get
A new **Bulk fee update** button on the Products & Inventory page (next to the existing price calendar). It opens a full-screen editable table, one row per weekly-priced class product per branch, so every fee for 2027 Term 1 can be entered in one place and saved together.

## Table columns
```text
Product | Branch | Current weekly | Current 4 wks | Current 12 wks | New weekly [input] | New 4 wks | New 12 wks | Change
```
- Current weekly = the price that would apply today for that branch (branch price if set, otherwise base price).
- 4 wks / 12 wks totals = weekly × 4 and × 12, shown as the amount the family pays (GST included, since 2027 Term 1 prices are GST-inclusive for both countries).
- New totals update live as you type; changed rows are highlighted; rows left blank keep the current price.
- Filters: country, branch, product search. A "Copy current to all blank" shortcut and a "+ % to all" helper for bulk increases.
- If a price is already scheduled for 2027 Term 1, it is pre-filled in the New weekly column.

## Save
- One **Save** button saves all changed rows at once, with a confirmation showing how many prices will change.
- Prices take effect from 2027 Term 1 onward; 2026 terms and existing invoices keep the old fees.
- Only the all-branch password or superadmin can open and save it.

## Technical details
- "Temporary table" is a UI working sheet; no new database table. Saves write to the existing scheduled-price records (`product_term_prices`, from_year 2027, from_term 1, per branch) via a new gated RPC `access_product_term_prices_bulk_set(p_password, p_rows jsonb)` calling `_settings_guard(..., require_all)`, upserting in one transaction.
- Rows: active Classes-category products with a weekly price × branches where the product is offered; current price via existing `get_term_unit_prices`/`termPrice.ts` resolution.
- New component `src/components/sales/BulkTermPriceDialog.tsx`, opened from `ProductManagementList.tsx`.
- Ad-Hoc Lesson included as a row so it can be updated in the same sheet.
