# Audit: how the /access Grading tab is built from invoices

## How it works today (confirmed by reading the code and live data)

The Grading tab shows three kinds of rows, all from `get_public_grading_list`:

```text
1. Registration rows  : a grading entry linked to one invoice line
                        (status, amount, invoice number come from that invoice)
2. Submission rows    : a grading payment form not yet turned into an invoice
3. /hello rows        : a grading invoice line made in /hello that has no grading entry
```

A grading invoice line becomes a grading entry in three different places:
- /hello and auto-invoiced forms: in the database, only when the line carries a grading slot.
- /access and staff invoices: in the browser after saving (`invoiceService.ts`), and it silently skips when no term can be worked out. Failures are swallowed.
- "Ready for grading" tick: creates a placeholder entry with no slot and no invoice.

## What the audit found

Checked 980 grading invoice lines, 1,095 grading entries and 651 payment forms.

Healthy:
- No entry points at a missing or wrong student's invoice, or at a non-grading line.
- No paid/verified grading invoice still shows a balance.
- No verified payment form is missing its invoice; no failed auto-invoices.
- Amounts: single-line and multi-line splits match the invoice total.
- 38 entries sit in a different slot than the invoice line, all are deliberate staff moves on the same date.
- Combined Foundation lines (about 15) share one entry by design.

Problems:
1. Paid grading lines missing from the tab. 71 live staff-made lines have no grading entry (55 in the last 120 days; about 16 in December for the 19–20 Dec gradings). Rule 3 only shows /hello invoices, so these students do not appear at all. Examples: INV-202612-0264 (Isla May Wicks), INV-202612-0274 (Arya Saofia), INV-202612-0056, INV-202612-0053. Most have no slot on the line, and the student still has an empty "ready" placeholder that was never joined to the invoice.
2. Possible double charges in December (same student, same belt step, several live invoices):
   - Bernard Angiras, Yellow >> Green Tip: INV-202612-0307, -0371, -0372 (S$92.65 each).
   - Nor Nathasia Tran, Red >> Black Tip: INV-202612-0212, -0287, -0315 (S$152.60 each).
   - Emma Xin Ru Tan, Foundation steps: INV-202612-0378, -0418, -0426.
   In each case one payment is verified and the others are still pending, yet the invoices show paid. The duplicate block only covers payment forms, not staff or /hello invoices.
3. "Paid" is all-or-nothing. A partially paid invoice shows as pending (Mishka Chugani, INV-202612-0379, S$0.80 short), and an invoice whose only payment is still pending shows as paid (see item 2).
4. One belt mismatch: Farhan Shaikh's entry says Red > Black Tip but the invoice line is Red Tip >> Red (INV-202612-0048).
5. Results recorded on unpaid invoices: 8 Australian students graded on 19/09/2026 with draft invoices (S$45–50 each, e.g. INV-2026-00617 Kangjun Cho), plus 2 drafts for 19 Dec (Matthew and Madelyn Ng, S$512.30 each) and one old draft.
6. Three students have two empty placeholder entries each (Hadi Rehman, Louis Hill, Luqman Mikhael); 204 placeholders in total have no slot and no invoice.
7. Combined Foundation invoices made by staff (e.g. Emma's) create one entry only when the browser step runs; when it does not, none of the steps appear.

## Plan

1. Make the database the single place that links a grading line to a grading entry, for every invoice source (/access, staff, /hello, auto-invoice). A line with no slot joins the student's waiting placeholder or creates an entry for the grading term, so nothing is silently skipped. The browser step stays as a harmless second pass.
2. Show every live grading line in the tab even if no entry exists yet, not only /hello ones, so a paid student can never be invisible.
3. Repair the 71 unlinked lines: join each to the student's placeholder or create the entry. Lines that are a second or third charge for the same step (item 2) are not linked; they are listed for review instead.
4. Flag duplicates: a "Possible duplicate" badge on rows where the same student has another live invoice for the same belt step in the same grading term, and block a new grading line for the same student and step unless staff confirm. No invoice is deleted or refunded by this work; the nine invoices in item 2 are left for you to decide.
5. Status wording in the tab: show the real invoice status (paid, verified, partially paid with balance, draft) and mark invoices whose payment is still awaiting verification.
6. Merge the three doubled placeholders; correct Farhan Shaikh's entry after confirming which step he is taking (left unchanged until confirmed).
7. Report only, no change: the unpaid-but-graded list in item 5.
8. Checks after the change: re-run every audit query and expect zero unlinked live lines; add tests for the linking rule and duplicate detection; open the Grading tab in the preview where a staff password is not needed, otherwise verify through data and tests.

## Technical details

- New trigger function on `invoice_items` (insert/update) generalising `_hello_link_grading_item`: handles lines without `metadata.grading_slot_id` by resolving the term from the invoice's class lines, line `term_id`, or the next visible slot for the student's branch; reuses the Foundation combined-step rule (`_grading_steps`); never touches entries with a result.
- `get_public_grading_list`: third branch drops the `created_by = 'public_hello_chat'` filter and renames source to `invoice`; registration branch keeps `i.status` and adds a pending-payment flag (exists non-rejected payment with `verification_status = 'pending'`).
- Duplicate check: SQL helper keyed on student + normalised "X >> Y" + grading term, mirrored in `src/utils` with a test; used by the list RPC and by the staff/`submit_public_chat_invoice` paths.
- Data repair in one migration, logged to `invoice_change_logs` (action `grading_link_repair`); no invoice totals, payments or statuses change.
- `PublicGradingList.tsx`: render the new flags; update `AGENTS.md` with the single-linking rule.

## Decisions needed from you later

- What to do with the nine possible duplicate invoices in item 2 (cancel, credit, or keep).
- Which belt step is right for Farhan Shaikh.
