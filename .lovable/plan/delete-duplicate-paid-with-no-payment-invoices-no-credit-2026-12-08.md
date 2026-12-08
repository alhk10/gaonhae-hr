# Delete duplicate "paid with no payment" invoices (no credit)

## What I found
All 19 invoices marked paid/verified with no payment recorded are copies of another invoice for the same student, same items and same amount. The other copy already has the real payment and the linked Uniforms & Guards order. None of the 19 has an order of its own.

| Duplicate (to delete) | Student | Amount | Real invoice kept |
|---|---|---|---|
| INV-2026-00372 | CLARISSA | 174.40 | INV-2026-00373 |
| INV-2026-00379 | CALEB | 174.40 | INV-2026-00420 |
| INV-2026-00380 | VIVIANA | 284.30 | INV-2026-00421 |
| INV-2026-00381 | LUQMAN MIKHAEL | 174.40 | INV-2026-00422 |
| INV-2026-00382 | PETER | 284.30 | INV-2026-00423 |
| INV-2026-00383 | ARA | 174.40 | INV-2026-00424 |
| INV-2026-00395 | LOUIS | 174.40 | INV-2026-00412 |
| INV-2026-00396 | EIJI | 174.40 | INV-2026-00415 |
| INV-2026-00397 | KEON | 174.40 | INV-2026-00418 |
| INV-2026-00399 | KILIAN | 174.40 | INV-2026-00413 |
| INV-2026-00400 | KIEVAN | 174.40 | INV-2026-00417 |
| INV-2026-00401 | COCO | 284.30 | INV-2026-00416 |
| INV-2026-00402 | EVAN YU | 174.40 | INV-2026-00414 |
| INV-2026-00403 | YADONG | 174.40 | INV-2026-00411 |
| INV-2026-00404 | KYLER HAEWON | 174.40 | INV-2026-00410 |
| INV-2026-00405 | RONAN GABRIEL | 174.40 | INV-2026-00409 |
| INV-2026-00406 | SHARVIN AANAV | 174.40 | INV-2026-00408 |
| INV-2026-00426 | CALEB | 284.30 | INV-2026-00385 |
| INV-2026-00624 | LI WEN | 30.00 | INV-2026-00625 |

## Steps
1. Re-check each pair right before deleting: same student, same items and total, kept invoice has a payment and the order, duplicate has no payment, order, credit or refund. Skip any pair that fails and report it.
2. Delete the 19 duplicates with their line items. No credit is created, no stock is moved, no orders are touched.
3. Confirm afterwards: the 19 are gone, kept invoices unchanged, no new credits, and no paid invoice without a payment remains.

## Technical details
- Direct data delete (not `_delete_invoice_with_refund`, which would create credits and return stock). Clear any pending request links first so foreign keys don't block.
- Draft duplicate INV-2026-00427 is not in this list; left alone unless you ask.
