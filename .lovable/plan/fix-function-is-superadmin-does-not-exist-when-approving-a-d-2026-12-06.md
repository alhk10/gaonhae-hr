# Fix "function is_superadmin() does not exist" when approving a deletion

## Cause (checked)
The new paid-amount lookup and the Superadmin approve routine call `is_superadmin()` with no arguments. The database only has `is_superadmin(user_email text)`, so the lookup fails before the refund prompt can open. This happens on /access Summary (Hp97533488) and on the Superadmin dashboard.

## Fix
- Recreate `invoice_deletion_paid_amount` so it checks the all-branch password first and only then checks the superadmin with `is_superadmin(<signed-in user's email>)`.
- Recreate `superadmin_invoice_deletion_approve` with the same superadmin check.
- No screen changes are needed.

## Check
- Call the lookup for Joash Chong's request with the all-branch password and confirm it returns his paid amount without an error.
- Then approve in /access Summary: the refund prompt should appear.
