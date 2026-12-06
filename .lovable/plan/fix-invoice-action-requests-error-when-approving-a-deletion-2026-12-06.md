# Fix "invoice_action_requests" error when approving a deletion

## Cause (checked)
Joash's invoice has an old edit/refund/cancel request stored in invoice action requests. That link blocks deletion: the database won't remove an invoice while one of these requests still points to it. Everything is rolled back, so nothing has been deleted or credited yet.

## Fix
- During deletion, mark any **pending** action requests for that invoice as rejected, noting "invoice deleted".
- Let action requests outlive their invoice: the invoice link is cleared (set to empty) when the invoice is deleted, so the request history is kept.
- No screen changes.

## Check
- Run a test deletion on a temporary invoice that has an action request attached, then undo it, and confirm the deletion succeeds and gives the right credit.
- Then approve Joash's deletion again: the refund prompt runs through to the end.
