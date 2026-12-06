# Fix: payment proof picture is blank in /access invoice previews

## What's wrong
Aerin's payment (PAY-202611-0114) has its proof saved as a private /hello upload. When the invoice preview opens with an /access password (not a signed-in account), the app asks storage for a viewing link using the visitor's own permissions, which are refused. So the thumbnail is an empty box and the popup shows only "Open in new tab".

## Fix
1. When the normal viewing link is refused for a payment proof, ask the existing server helper (already used by the School Fees tab) to create the link instead. This applies everywhere proofs are shown: invoice previews, Summary approvals and payment lists.
2. In the proof popup, show "Loading…" while the picture loads and "Couldn't load proof" if it still fails, instead of a blank space.

## Check
Open Aerin's INV-202611-0074 preview with an /access password: thumbnail shows, popup shows the full picture, "Open in new tab" opens it.

## Technical details
- `src/utils/storageUrl.ts` `resolveStorageUrl`: on `createSignedUrl` error for bucket `payment-proofs` with a path matching the `sign-payment-proof` allow-list, call `supabase.functions.invoke('sign-payment-proof', { body: { paths: [path] } })` and return `urls[path]`; cache results in memory for ~50 min.
- `SignedImage`: add loading/error fallback state used by `InvoicePaymentsList` and `SummaryApprovalRow` previews.
- No database change.
