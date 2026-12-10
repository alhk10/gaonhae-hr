# Standardise approvals and verifications (Superadmin dashboard + /access Summary)

## Goal
Every approval and payment verification looks and reads the same in the Superadmin dashboard and in /access Summary (Hp97533488): same card layout, same clickable student name and invoice number, same wording for what is requested and the money involved.

## Current state (checked)
- /access Summary uses one shared row (SummaryApprovalRow) with clickable name and invoice buttons, plus shared lists for overpayments, shortages, grading and discount overrides.
- The Superadmin dashboard uses about 18 separate approval cards (payment verification, grading/competition/seminar/guards submissions, invoice deletion, discount, invoice actions, refunds, registrations, withdrawals, merges, stock transfers, leave, claims, slot bookings). Each lays out names, amounts and descriptions its own way, and most names and invoice numbers are plain text.

## Standard card (one layout for every approval)
```text
[Type badge] [Branch]                          [submitted DD/MM/YYYY HH:mm]
STUDENT NAME (clickable)   ·   INV-xxxx (clickable)   ·   invoice status
Request: plain sentence of what is being asked
Money:  Invoice total | Paid | Scanned | Difference (Short / Over) | Balance due
Details: items / slot / event / reason / requested by
[proof thumbnails]                       [Reject]  [Approve / Verify]
```
- Money row shows only the figures that apply, always with the same labels, currency (S$ / A$) and colours: Short red, Over amber, Matched green.
- "Request" uses fixed phrases per type, e.g. "Verify payment", "Delete invoice — payment refunded as credit", "Discount S$25.00 on class line", "Change size Red / L → Red / XL", "Overpayment S$40.00 — credit or apply to another invoice", "No changes – note only".
- Name opens the student dialog; invoice number opens the invoice preview with its payments, in both places.
- Mobile: stacked card; desktop: same card in a list (no separate table layouts).

## Notification items (no approval needed)
- Notices that only need to be read use the same card, with a single "Mark as seen" button instead of Approve / Reject: grading fee overrides, discount overrides, 1-week Ad-Hoc price overrides, auto-verified payments, trial requests and chat callback alerts.
- Clicking "Mark as seen" hides the item straight away on both pages; it stays hidden after refresh, and marking it seen in one place hides it in the other.
- Notification items sit in their own "Notifications" group below approvals, with a count.

## Steps
1. Build one shared approval card and a shared money summary (paid / scanned / difference / balance) used by both pages.
2. Move /access Summary rows (payments, overpayments, shortages, invoice actions, deletions, discounts, refunds, overrides) onto it.
3. Move every Superadmin dashboard approval section onto it, keeping each section's existing approve/reject actions and rules unchanged.
4. Make name and invoice number clickable everywhere, reusing the existing student and invoice dialogs (signed-in superadmin and password sessions).
5. Move notification items onto the card with Mark as seen, saved in the database so it hides on both pages.
6. Check each type in the browser on both pages: a matched payment, a short payment, an overpayment, an invoice deletion, a discount and an edit request.

## Equal control: superadmin and Hp97533488
- Every approval, verification and notification on the Superadmin dashboard also appears in /access Summary for Hp97533488, with the same buttons (approve, reject, verify, resolve, mark as seen) and the same results.
- Types currently only on the Superadmin dashboard (e.g. leave, claims, slot bookings and edits, stock transfers, inventory orders, registrations, withdrawals, merges, payment and grading deletions, submission deletions) get password-checked actions so Hp97533488 can act on them too.
- Branch passwords keep their current, narrower access.

## Not changing
What approving does, and how payments are verified or counted stay exactly as they are — this is layout and wording only.

## Technical details
- New `src/components/common/approvals/ApprovalCard.tsx` and `ApprovalMoney.tsx`; a per-type `describeApproval(type, raw)` helper returns request sentence, money figures and details.
- Reuse `StudentNameButton` / `InvoiceNumberButton`; Superadmin dashboard gets a wrapper providing the same open-student / open-invoice dialogs.
- Money figures come from existing fields (`scan_amount`, `amount`, invoice `total_amount`/`amount_paid`/`balance_due`, shortage rows) — no database changes. Where a list lacks invoice totals, fetch them via existing reads (password RPCs for /access).
- Seen state: reuse the existing seen flags on grading/discount override logs; add a shared `seen_at`/`seen_by` where a notification type has none, set through one password-or-superadmin RPC, and filter `seen_at is null` in every list.
- Equal control: for each Superadmin-only action add an `access_*_decide` SECURITY DEFINER wrapper gated by the all-branch password that calls the same logic as the superadmin path (no duplicated rules); list reads via `access_*` RPCs since password sessions have no table access.
- Add an AGENTS.md rule: all approval lists render through `ApprovalCard`.
