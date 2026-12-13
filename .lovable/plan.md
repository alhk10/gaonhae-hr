# 2027 prices must start only in 2027

## What the audit found

Checked: every saved invoice line for a 2027 term, the price list a visitor's browser receives today, the price lock, the GST rule, and each place that creates an invoice (/hello, Pay School Fees, /access, signed-in staff, outside-customer invoices).

### Correct today
- All 234 class lines on 2027 Term 1 invoices (218 staff-made, 16 from /hello) are at the 2026 price with GST added on top. None is at a 2027 price, and none has GST folded into the price.
- All class lines invoiced since the new prices were entered on 08/12/2026 (93 for 2027 Term 1, 5 for 2026 Term 4, 1 with no term) match the 2026 price.
- The 2026 price list itself was not overwritten. The 79 new prices sit separately as "from 2027 Term 1" (Balmoral, Bukit Merah, Jurong West, Kembangan, Yishun).
- Morley has no 2027 prices or 2027 terms entered, so nothing changes there.

### Oddities
1. **2027 Term 2, 3 and 4 are not protected.** The rule that holds 2026 pricing until 31/12/2026 covers Term 1 only. An invoice made today for 2027 Term 2 or later would treat GST as already included, and for signed-in staff it would also use the 2027 price. /hello offers these terms to families now. No such invoice exists yet.
2. **/hello and /access will not switch to the 2027 prices on 01/01/2027.** The new price list reaches only signed-in staff; a /hello visitor or a password-only /access session receives an empty list. From 1 January those two would keep the 2026 figure while GST switches to "included", so families would pay less than today (Balmoral Foundation to Red 1x Weekend: S$48.75 a week instead of the new S$53.75; today it is S$53.14 with GST). Pay School Fees in the student portal would charge the new price, so the routes would disagree.
3. **/hello takes the class price from the visitor's browser** and does not check it against the price list.
4. **Eight-hour mismatch on 02/01/2027.** For items without a term (uniforms, guards), the screen switches to GST-included at midnight Singapore time, but the saved invoice switches at 8 am.

### By design, not changed
- 2027 memberships are sold now with GST included (9 lines so far).
- The extra S$10 early discount for 2027 Term 1 paid by 31/12/2026.
- Unpaid 2027 Term 1 invoices made in 2026 keep their 2026 price after 1 January (178 are unpaid today).

## What will change

1. While it is still 2026 in Singapore, every Singapore invoice uses 2026 prices with GST on top, whichever 2027 term it is for. Memberships stay as they are.
2. From 01/01/2027, /hello, /access, Pay School Fees and signed-in staff all receive the same 2027 price list.
3. /hello checkout sets the weekly class price itself from the price list for the chosen term, so the saved price cannot differ from the list.
4. The GST switch for items without a term happens at midnight Singapore time on both the screen and the saved invoice.

No existing invoice is changed.

## Technical details

- `_prepay_2027_locked(p_on)`: return true whenever Singapore today <= 2026-12-31 (drop the `< 2027-03-01` term condition). `_gst_inclusive` and `_product_term_price` already call it. Mirror in `taxInclusiveFor` (`src/utils/taxMode.ts`): Singapore returns false while today <= `PREPAY_2027_DEADLINE`.
- Check `_membership_price`, `hello_add_membership*` and the membership branch of `submit_public_chat_invoice` still mark membership lines GST-included without relying on `_gst_inclusive`; keep them unchanged.
- `get_term_unit_prices`: make it `SECURITY DEFINER` with `search_path = public`, since `term_calendars` is readable only by `authenticated` and the function returns nothing to `anon`. Keep execute for `anon` and `authenticated`.
- `submit_public_chat_invoice`: for a class line with a `term_id` on a normal weekly plan, use `_product_term_price(product, branch, term)` when it returns a value; leave 1-week ad-hoc pricing, packages and memberships as they are. Confirm the exact plan conditions from the function body before patching.
- `_gst_inclusive`: replace `CURRENT_DATE` with `(now() AT TIME ZONE 'Asia/Singapore')::date`; same for the `CURRENT_DATE` passed by `submit_public_chat_invoice` and `create_external_invoice`.
- Tests: `taxMode` cases with a fixed "today" (12/12/2026 Term 1 and Term 2 both GST on top; 01/01/2027 Term 1 included); term-price resolution before and after the deadline.
- Rolled-back trial runs: a /hello checkout for 2027 Term 2 today saves the 2026 price with GST on top; `get_term_unit_prices` called as `anon` returns rows once the lock is simulated off.
- On-screen check on /hello: pick 2027 Term 2 and confirm the 2026 price with GST added.
- Update the GST rule line in `AGENTS.md` and the GST memory note; remove the matching gotcha if the two defaults now agree.
