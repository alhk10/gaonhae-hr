# Membership payments on /hello: fix items 1-5 and add exemptions

## What changes for families and staff

1. **No extra cent at Pay.** When a membership and the early payment discount are both added to an unpaid 2027 invoice, GST is worked out from the class lines after discount plus the GST already inside the membership price. Example: S$637.65 invoice + Basic S$40 with S$20 early discount = S$655.85.
2. **Backing out always leaves the invoice as it was.** The two automatic undo steps (early discount and membership) run together in a fixed order, both when the family leaves and in the 30-minute clean-up, so a removed membership can never stay in the invoice total.
3. **One membership per student per year.** New Term Fees checkout refuses a membership when the student already has a 2027 membership on record, with a clear message, and takes the same per-student lock as the other membership paths.
4. **Membership only with a 2027 term.** The prompt moves from "Pay Term Fees clicked" to the point where a 2027 term has been chosen. A membership picked earlier is dropped if the family ends up paying a 2026 term, and the checkout also refuses a 2027 membership without a 2027 class line.
5. **Part-paid invoices no longer dead-end.** When the outstanding invoice already has a payment, the chosen membership goes on its own invoice (same as a late membership after Term 1 is paid) and is paid together with the outstanding balance. If the family leaves without paying, that new membership invoice is removed.

## Exemptions

- Students of Carpe Diem branches (partner-billed branches), Headquarters, and students flagged as employees are exempt from the 2027 membership.
- Exempt students never see the membership prompt or popup on /hello, and the checkout refuses a membership line for them.
- In the /access Membership tab they show as "Exempt" instead of "No membership", and are left out of the "Paid Term 1, no membership" count.
- Staff can still add a membership line manually on an invoice if ever needed.

## Not changed

- The six invoices that were charged GST on top stay for staff review.
- Arthur's and Julian's unpaid S$40 invoices, tier upgrades, and the popup wording (items 6-8, 10) are not part of this change.

## Technical details

Database migration:
- New `_membership_exempt(p_student uuid)`: true when `students.is_employee`, the home branch has `term_fees_external`, or the branch is Headquarters (matched by a `branches` flag/name lookup kept in one place). Used by `hello_membership_offer`, `hello_membership_status`, `hello_add_membership`, `hello_add_membership_to_invoice`, `submit_public_chat_invoice`, and returned as `exempt` by `access_membership_payments`.
- `hello_apply_prepay_discount`: in the GST-on-top branch, compute header GST as `_tax_floor(class net after discount x rate)` plus the stored tax of GST-included lines, instead of back-deriving the base from the header tax.
- `_membership_adj_cleanup`: revert any prepay adjustment on the same invoice first (call `_prepay_revert`) before `_membership_adj_revert`; `hello_membership_offer` calls `_prepay_cleanup(NULL)` rather than the membership-only clean-up. `pay_public_chat_invoice` finalises (deletes) both adjustment rows on payment.
- `submit_public_chat_invoice`: for a membership product, take `pg_advisory_xact_lock('membership:'||student)`, raise if a membership for that year exists, if the student is exempt, or if the cart has no class line for a term starting in that year.
- `hello_add_membership_to_invoice`: when the invoice has a non-rejected payment, call `_membership_own_invoice` and record a `hello_membership_adjustments` row pointing at the new invoice; `_membership_adj_revert` deletes that whole invoice when it is membership-only and unpaid.

Frontend (`src/pages/public/PublicHelloChat.tsx`):
- Remove the `fees-start` prompt; keep the `fees` prompt, which already checks the chosen term starts in 2027; clear `feesMembershipRef` when the category, student or term changes.
- Pay invoices: after picking a membership on a part-paid invoice, add the returned membership invoice to the invoices being paid.
- `MembershipTab.tsx` / `membershipService.ts`: show "Exempt" and exclude exempt students from the missing-membership filter.

Checks:
- Tests in `src/utils/membership.test.ts` for the S$655.85 total (Basic and Silver).
- Rolled-back database dry runs: membership + early discount total; undo order after 30 minutes; duplicate membership refused; 2026 term refused; part-paid invoice produces its own invoice; exempt student (Carpe Diem, Headquarters, employee) gets no offer.
- /hello walk-through in the preview on an unpaid 2027 invoice, backing out without paying.
- Update `AGENTS.md` and memory with the exemption rule.
