# Fix Lucas's Limited Edition invoice (INV-202612-0207)

## What went wrong
- Lucas ordered through the regular /hello "Uniforms & Apparel" payment list, not the Limited Edition pop-up. That list shows the Christmas T-shirt like an ordinary item, with no colour or size choice, so no design or size was saved.
- When the order was saved, the Limited Edition price check read the 9% GST as "9 times" instead of "9%". It charged GST of S$247.68 on S$27.52, making a total of S$275.20 instead of S$30.00.
- This is the only invoice affected.

## Changes
1. Fix the price check so the GST rate works whether it is saved as 9 or as 0.09. A S$27.52 shirt plus GST then comes to S$30.00.
2. Remove Limited Edition items from the regular /hello Uniforms & Apparel list, so families can only order them through the Limited Edition pop-up, where colour and size must be chosen.
3. Correct INV-202612-0207: set the line to S$30.00 (S$27.52 plus S$2.48 GST). The S$30 Lucas already paid then covers it, so it shows as paid with nothing left to pay. The matching Uniforms & Guards order updates to S$30.00 too.
4. Add colour and size to Lucas's line once you tell me what he chose. The invoice then reads, for example, "2026 Limited Edition Christmas T-shirts (White / M)" and the order shows in Uniforms & Guards with those details. Until then, staff can also set them under Adjust invoice.

## Technical details
- `_le_line_normalize` trigger: use `rate = CASE WHEN tax_rate > 1 THEN tax_rate/100 ELSE tax_rate END`. `submit_public_chat_invoice` stores percent (9), but the trigger assumed a fraction.
- PublicHelloChat product lists: filter out products backed by `limited_edition_products`.
- Data fix with run_sql on invoice_items, then invoices recalculate, then `_le_sync_invoice` updates guards_purchases GP2612058536.
- Add a regression check for 9 and 0.09 rates producing S$30.00 on S$27.52.
