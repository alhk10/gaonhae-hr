# Audit: how the /access Membership tab is built from invoices (Singapore and Morley)

## How it works today (confirmed)

```text
invoice line with a 2027 membership product
   -> membership record (one per student per year)
   -> Membership tab row + invoice status + latest payment on that invoice
   -> badge on Students / Attendance only when the invoice is paid or verified
```

- A membership record is created the moment a membership line is added to any invoice (staff or /hello).
- It is removed when the line is refunded or deleted, or the invoice is cancelled.
- The tab also lists active Singapore students who have no 2027 membership.

## What the data shows now

Healthy:
- 9 membership lines, 9 membership records, all linked one-to-one (8 Basic, 1 Silver).
- No record points to a cancelled or refunded invoice, the wrong student, the wrong branch, the wrong tier or the wrong expiry date.
- No student has two live membership lines. No half-finished /hello membership changes are left behind.

Problems found:
1. Membership charged with GST on top in /hello checkout. Six invoices made through a new /hello checkout (INV-202612-0369, 0370, 0380, 0420, 0432, 0439) charged Basic at S$43.60 and Silver at S$109.00. The rule is S$40 / S$100 including GST. Memberships added to an existing invoice were charged correctly (S$40). Total overcharge: S$27.00. The tab shows S$40.00 / S$100.00 for all of them, so it hides the difference.
2. Wrong status for unpaid memberships on part-paid invoices. ARTHUR DA SHUO CHIANG (INV-202612-0078) and JULIAN SHAO-WILSON (INV-202612-0108) had a membership added on 12/12 to invoices already paid on 07/12. Each still owes S$40. The tab labels them "pending" and shows the older class-fee payment as if it were the membership payment. They should read "unpaid, balance S$40".
3. Payment shown is the newest payment on the whole invoice, whatever it was for and whatever its state. A newer rejected proof would mark a fully paid membership "rejected".
4. 47 students have paid 2027 Term 1 fees but have no membership. The tab mixes them into the general "No membership" list (about 540 students) with no way to pick them out.
5. OLIVER ZHIHAN LIU (Balmoral) is withdrawn but holds a paid Basic membership (INV-202612-0432). Left for staff to review, nothing changed.
6. Weak spots with no bad data yet:
   - If a student's first membership line is unpaid or later cancelled, a second membership line on another invoice is ignored, so a paid membership can show as none.
   - Re-opening a cancelled invoice does not bring its membership back.
   - "Invoiced" date uses when the invoice was entered, not its invoice date.
   - Trial students are left out of the "No membership" list.

## Morley membership (new)

What exists today:
- Morley sells one membership, "Annual Membership Fees" (A$40, Basic only). It is an ordinary product, so it creates no membership record, no tab row and no badge.
- 22 Morley students have it, one line each, all on verified invoices dated 10/04/2026 to 09/11/2026. 21 are active, 1 is withdrawn.
- Amounts charged: 10 at A$40, 1 at A$20, 6 at A$10, 5 at A$0.
- Morley has 68 active students, so 47 have no membership line.
- No other Australian branch has used this product.

What will change:
- Morley's "Annual Membership Fees" becomes a Basic membership: every such invoice line creates a membership record, the same way as Singapore, and follows the same refund, cancel and re-open rules.
- The 22 existing lines are loaded as Basic memberships. No invoice, amount or payment is changed.
- The Membership tab shows Morley rows next to Singapore rows, in A$, with the same statuses, filters and links. Its "No membership" list includes active Morley students.
- Morley students with a paid membership get the Basic badge on the Students list and on Attendance.
- Morley stays Basic only: no Silver, Gold or Platinum, no private lessons, and no /hello membership prompt. The Singapore price rule (S$10 per remaining term) is not applied to Morley lines; staff keep entering the Morley amount.
- A$0 lines on a verified invoice count as paid and are marked "waived" in the tab.

Assumption to confirm: a Morley membership covers the calendar year of its invoice date, so the 22 existing ones are 2026 memberships and a new line dated 2027 starts a 2027 membership. The tab gets a year picker (2026 / 2027) and badges show the current year's membership. Tell me if Morley memberships should instead run 12 months from payment or follow another rule.

## Steps

1. Fix the /hello checkout so membership prices include GST (S$40 / S$100 / S$150 / S$200 total), and add a test with those amounts.
2. Hold the six overcharged invoices unchanged until you decide: credit the S$3.60 / S$9.00 back to each family, or leave them. I will ask this when building.
3. Membership tab status: derive it from the membership's own invoice balance and the payments that count, not the newest payment. Statuses: paid, part-paid/unpaid with balance, pending proof, shortage, rejected (only when nothing else covers it).
4. Show the amount actually charged for the membership (including GST) and flag any that differs from the price list.
5. Add a "Paid Term 1, no membership" filter and count; decide per data whether partner-billed branches (Carpe Diem) and non-teaching branches belong in "No membership".
6. Make the membership record follow the invoice in every case: move to the next live membership line when the first is cancelled or refunded, return when an invoice is re-opened, and prefer a paid line over an unpaid one.
7. Use the invoice date for "Invoiced" and for sorting.
8. Check side effects of adding a membership to an already-paid Term 1 invoice: confirm Arthur and Julian still count as term-fee-paid for attendance and grading while only the S$40 is owing; fix if not.
9. Check that editing an invoice in /access does not delete and recreate the membership line (which would reset used private lessons).
10. Morley: mark the Morley product as a Basic membership, load the 22 existing lines, add the year picker, show A$ rows and badges, and keep the Singapore price rule and /hello prompt away from Morley. Add a test that a Morley line keeps the amount staff entered.
11. Re-run the whole reconciliation (lines vs records vs tab vs badges) and report counts before and after. Open the tab's data through the same staff function for one single-branch password scope and the all-branch scope.

## Technical details

- Source: `student_memberships` filled by trigger `_membership_from_item` (AFTER INSERT on `invoice_items`, `ON CONFLICT (student_id, membership_year) DO NOTHING`); removed by `_membership_on_refund`, `_membership_on_invoice_cancel` and FK cascade.
- Tab: `access_membership_payments` (lateral latest `payments` row, `i.created_at` as invoice date, `ii.total_amount` as amount) and `statusOf` in `MembershipTab.tsx`. Badges: `access_memberships_list` + `membershipIsPaid`.
- GST: product metadata has `gst_included: true`, but `submit_public_chat_invoice` lines are stored `tax_inclusive: false` with 9% added at invoice level (e.g. INV-202612-0380: (660 − 20 + 40) × 1.09 = 741.20). `hello_add_membership_to_invoice` lines carry `gst_included: true` and tax 3.30 inside 40.
- Changes: one migration (rewrite `access_membership_payments`, add a resync function + triggers on invoice status/line changes, fix membership line pricing in `submit_public_chat_invoice`), `MembershipTab.tsx`, `membershipService.ts`, a status helper with a test, matching checks in `PublicHelloChat.tsx` cart totals.
- Morley: product `188011bf-…` ("Annual Membership Fees", category Other Miscellanous) gets metadata `membership_tier: basic`, `country: australia`, no fixed `membership_year`; `_membership_from_item` then takes the year from the invoice issue date instead of defaulting to 2027. `_membership_line_label` leaves Morley descriptions unchanged. `InvoiceDialog.tsx` (~line 1181) calls `membership_price` for any product with `membership_tier`; it must skip non-Singapore products or it would reprice Morley lines. `access_membership_payments` and `access_memberships_list` get a year argument instead of the fixed 2027, and the "no membership" half includes Morley. `MembershipBadge` drops the hard-coded "2027".
- No invoice totals, payments or statuses are changed by this plan except what you approve in step 2.
