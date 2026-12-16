# Invoice editing
- Restricted invoice editing reuses `InvoiceDialog` with `detailsOnly` and saves only through `access_invoice_limited_edit`; server-side allowlisting preserves financial fields and synchronizes linked orders and schedules.- Bulk fee updates (BulkTermPriceDialog) write scheduled rows via `access_product_term_prices_bulk_set` (all-branch guard), so bulk and single-product schedules share one price source.

- Invoice status follows the balance: the `zz_invoice_status_follows_balance` trigger downgrades paid/verified when payments are short, and every edit path ends in `recalc_invoice_from_payments` (`admin_recalc_invoice` for signed-in superadmin), so no screen can show Paid with money owed.
- Edited lines save `metadata.line_discount` via `editItemMetadata`/`_edit_item_metadata`; `inferInvoiceEditDiscount` trusts the saved total over a stale note, so opening Edit never reprices.
- Staff may split one term across class products: `splitClassTerm` resolves non-overlapping coverage and allocates full-term discounts once; create/edit booking sync is grouped per invoice and term so one line cannot erase another line's classes.
