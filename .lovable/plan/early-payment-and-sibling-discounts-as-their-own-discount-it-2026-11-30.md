# Early Payment and Sibling discounts as their own Discount items on invoices

## What changes
Discounts stop being hidden inside the class line. Each invoice gets separate items from a new **Discount** category:

```text
Weekday class – Term 1 2027 (10 weeks)     10 × $42.00   $420.00
Early Payment Discount                                    -$10.00
Sibling Discount                                          -$20.00
Subtotal > Discount > GST > Total  (GST still on the discounted subtotal)
```

- **Early Payment Discount** ($10): added only when the class line pays a full 10- or 12-week term, on or before the term start date. Any other number of weeks gets no early discount.
- **Sibling Discount**: added only when the class line pays 4 weeks or more (full term $20, Yishun $10; 4+ weeks but less than a full term $5; under 4 weeks none). Still once per student per term.
- Both apply in /hello and in /access invoices (new invoice, Pay School Fees), and show in the invoice view, PDF and WhatsApp/SMS text.
- If staff change the weeks on the class line, the discount items are added, changed or removed to match. Staff can still remove or change them by hand; changes are logged as discount overrides like today.
- Removing or refunding the class line also removes its discount items.
- Totals, credits, term coverage and grading checks stay the same, because the discount items are linked to their class line.
- Existing invoices are not changed.

## Steps
1. Create the **Discount** category with two products, Early Payment Discount and Sibling Discount, available at all branches and hidden from shop lists.
2. Update the shared discount rules: early only for full 10/12-week terms, sibling only for 4+ weeks.
3. /access invoice screens: add or update linked discount items instead of discounting the class line.
4. /hello checkout: send the discount items with the class line; the server repeats the same check so the amounts can't be changed by the visitor.
5. Show discount items as negative lines in the detail view, PDF and text message, and make "sibling discount already used this term" checks recognise the new items as well as old invoices.
6. Tests for both week rules; create a test invoice with both discounts, check the PDF and total, then delete it.

## Technical details
- Migration: `product_categories` row "Discount", two `products` (inactive for catalogue, `metadata.discount_kind = 'early'|'sibling'`), negative `unit_price` set per line; `invoice_items.metadata = { discount_kind, discount_for_item: <class line client id/term_id> }`.
- Update `siblingAmountFor`/`earlyPaymentDiscountFor` in `src/utils/schoolFeePlan.ts` (early requires weeks equal to the term's full weeks of 10 or 12); SQL `sibling_discount_used` also counts `discount_kind='sibling'` items.
- `submit_public_chat_invoice`: validate discount items against the same rules server-side.
- Confirm `_term_coverage`, `_payment_counted_amount` and grading eligibility read only class lines' quantity, so negative lines don't affect weeks paid.
