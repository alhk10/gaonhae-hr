# Roadmap — standardise approvals (Superadmin dashboard + /access Hp97533488)
- [x] Shared money line (Invoice total / Paid / Scanned / Difference / Balance due) on /access payment rows
- [x] Discount & grading overrides: "Mark as seen" on both pages, seen items hidden everywhere
- [x] Clickable name + invoice number in Superadmin payment verification, invoice actions, deletions, discounts, withdrawals
- [x] Shared card layout for all Superadmin sections, including /hello submissions
- [x] Same card for all /access approval lists (overpayments, shortages, discounts, refunds, edits, deletions)
- [x] Mark as seen for trial requests, auto-verified payments and chat callbacks (Notifications card, both pages)
- [x] Equal control: withdrawals, payment, grading and submission deletions, leave, claims, stock transfers, student merges, booking changes and purchase orders now decidable by Hp97533488 in /access Summary

# Roadmap — 2027 Term 1 payment audit
- [x] Repair double-counted discounts on staff-made invoices without changing totals or payments
- [x] Verify /hello outstanding-invoice sign-in, membership prompt, PDF, prepay total and unpaid restoration
- [x] Keep staff-created class-line GST aligned with prepay discounts and restore it exactly on exit
- [x] Verify two-part payment recalculation and remove temporary test data
- [x] Add and run invoice/discount regression tests and typecheck


## Grading tab audit (12/12/2026)
- [x] Join grading lines to entries in the database for every invoice source
- [x] Show every live grading line in the tab; flag possible duplicates and pending payments
- [x] Repair recent unlinked lines (logged as `grading_link_repair`)
- [ ] Waiting on owner: what to do with the possible duplicate invoices (Bernard Angiras, Nor Nathasia Tran, Emma Xin Ru Tan)
- [ ] Waiting on owner: Farhan Shaikh's belt step (entry Red > Black Tip vs invoice Red Tip >> Red)
- [ ] Waiting on owner: Rachel Yeoh has two grading invoices on one entry (INV-202612-0038 and INV-202612-0053)


## Membership tab audit (13/12/2026)
- [x] /hello new checkout charges memberships GST-included
- [x] Membership record follows live invoice lines (cancel, refund, delete, re-open, paid first)
- [x] Tab: year picker, database status, charged amount and price flags, Paid Term 1 filter
- [x] Morley Basic memberships loaded (22) with badges
- [ ] Staff review: six memberships charged GST on top (INV-202612-0369, 0370, 0380, 0420, 0432, 0439)
- [x] Late memberships (after Term 1 is paid) go on their own invoice; moved Arthur Da Shuo Chiang's and Julian Shao-Wilson's


## /hello membership payment fixes (13/12/2026)
- [x] Membership + early payment discount at Pay totals to the cent (S$655.85 Basic, S$715.85 Silver, S$765.85 Gold on a S$637.65 invoice)
- [x] Backing out or the 30-minute clean-up restores the invoice, in the right order; drafts stay drafts
- [x] Checkout refuses a second membership and a membership without a term of that year
- [x] Prompt appears only after a 2027 term is chosen, not on Pay Term Fees
- [x] Part-paid invoice: membership goes on its own invoice, removed if unpaid
- [x] Carpe Diem, Headquarters and employee students exempt (no prompt, no charge, "Exempt" in Membership tab)
- [ ] Waiting on owner: INV-202612-0121 (AARI SANJIV) lost its GST through an approved edit (S$637.65 to S$585.00)

## 2027 price-start safeguards (13/12/2026)
- [x] Hold 2026 prices and GST-on-top for every future term until year-end
- [x] Make scheduled prices available equally to /hello, /access and signed-in staff
- [x] Validate normal weekly /hello class prices on save; keep memberships and one-week exceptions unchanged
- [x] Align Singapore midnight GST defaults and run regression tests and rollback-only checkout checks
- [x] Check /hello 2027 Term 2 on screen and verify saved invoices stay unchanged

## Manual search and complete merge for students (13/12/2026)
- [x] Search & pick: find records despite misspelled names or a wrong birth date, keep a selection across searches
- [x] Scan: new Similar name option with the reason shown
- [x] Staff choose the correct name, birth date, belt, branch, mobile and email; preview of what will be combined
- [x] Merge moves everything (invoices, gradings and results, memberships, certificates, progress cards, extra branches, bank payers, SMS, Perth entries, override history); same-term gradings are combined
- [x] Approval cards show chosen details, summary and warnings
- [ ] Owner to note: BAFC7668… student appears twice in the /access Students list (not caused by this work)


- [x] Item refund approvals: discount lines follow their class line, discount taken off once, one all-or-nothing refund step (13/12/2026)

## Membership GST consistency (14/12/2026)
- [x] Trace new and outstanding /hello membership payments and staff save paths
- [x] Protect membership-inclusive prices in staff preview and both save paths
- [x] Clarify included membership GST in payment breakdowns
- [x] Report historical overcharges without changing existing invoices or payments
- [x] Run regression tests, rolled-back saves and browser checks (signed-in staff sessions unavailable on the external Supabase project)

## Hidden grading slots in staff edit (14/12/2026)
- [x] Staff slot lists include hidden double promotion / video slots, marked "(hidden)"
- [x] Moving to another day clears the remembered original slot

## /hello Back navigation (15/12/2026)
- [x] Step back to the recognised student menu; another Back refreshes and clears
- [x] Share browser and on-screen Back, preserve payment cleanup and discard stale responses
- [x] Run navigation tests and browser checks, including delayed unpaid adjustment restoration (test student and simulated responses; no real payment submitted)

## Invoice status follows the balance (15/12/2026)
- [x] Database rule: never Paid / Paid & Verified while payments are short; School Fees Verify and edits recalculate
- [x] Edit window trusts saved totals over a stale discount note; approved edits store the new discount
- [x] Corrected INV-202611-0203 (S$485.00 + S$43.65 = S$528.65, balance S$18.00), INV-202612-0407 status and five stale notes
- [ ] Staff: apply LILY ICE NEO's S$18.00 credit to INV-202611-0203 (or collect S$18.00) — waits on staff

## Membership overcharges put right (15/12/2026)
- [x] Five /hello invoices from 11–12/12/2026 had 9% GST added on top of a GST-included membership (INV-202612-0369, 0370, 0380, 0420, 0439)
- [x] Membership lines corrected to list price, totals reduced, S$23.40 added to the five students' credit, history recorded

## Grading remarks and Medical Certificate (15/12/2026)
- [x] Remark list reduced to AWOL, Medical Certificate, Double Testing, Video Testing; older saved remarks stay visible on their own entries
- [x] Medical Certificate moves the entry to the next suitable slot, or waits and moves when a slot is created; clearing returns it

## Membership lost at /hello payment (15/12/2026)
- [x] Leaving the pay screen for the banking app no longer removes the membership and early discounts
- [x] Submitting proof compares the amount shown with the invoice; choices are put back or the payment is refused
- [x] RILEY GOH INV-202612-0145 corrected: Basic membership and early discounts restored, S$655.85, paid S$655.86, S$0.01 credit
- [x] KILIAN TAN INV-202612-0150 S$10.90 is now queued for staff credit review (credit is not issued until reviewed)

## Double Testing uses existing slots (15/12/2026)
- [x] Replace automatic slot creation with same-term ±10-day eligible selection and refusal when none exists
- [x] Sequence edit saves and show actual destinations and Mass edit failures
- [x] Run rollback regression tests and staff screen checks without moving real students (screen checks used simulated responses)

## Uncollected Uniforms, Guards & Accessories (15/12/2026)
- [x] Show invoice number and product name, size, colour and quantity on Summary orders
- [x] Add Collect using the existing verification, variant, date and signature rules
- [x] Run formatter tests and desktop/mobile browser checks without collecting a real order
- [x] Highlight uncollected orders amber after one week and red after three weeks with text labels
- [x] Test exact age boundaries and desktop/mobile presentation without changing orders

## Transaction Delete Request details (15/12/2026)
- [x] Show live transaction, branch and invoice totals with clickable student and invoice links
- [x] Verify every source type, fallbacks, desktop/mobile links and unchanged approval behaviour

## Pay Membership Fees in /hello (15/12/2026)
- [x] Show Pay Membership Fees under Pay Term Fees for unpaid 2027 memberships, including before Term 1
- [x] Reopen existing unpaid/partial invoices and prevent duplicate membership invoices
- [x] Run membership-state tests, rollback database checks and desktop/mobile browser checks without real payments

## Hide tallied auto-verified payments (16/12/2026)
- [x] Notifications leave out auto-verified payments that fully tally and are not duplicates
- [x] Run rollback test and compare the live list (3 exceptions remain)

## Submission Correction Request details (16/12/2026)
- [x] Show live transaction, branch and invoice details with clickable student and invoice links
- [x] Verify every source, fallbacks, desktop/mobile links and unchanged approval behavior

## Cancel invoice without refund (16/12/2026)
- [x] Add superadmin Cancel & no refund while retaining the cancelled invoice and payment history
- [x] Verify no credit or held-credit release, unchanged refund behavior, and desktop/mobile actions without changing a real invoice

## Mark as seen error (16/12/2026)
- [x] Mark as seen hides its row at once and no longer reloads the whole page
- [x] Mark all as seen for discount and grading fee overrides
- [x] Summary paid/unpaid and monthly counts in one fast request, figures matched before/after
- [x] Stopped the staff page reloading itself in a loop (signing proof links counted as a save)
- [x] Browser check of rapid clicks and Mark all on superadmin dashboard and /access (simulated saves)

## One Approval Requests area (16/12/2026)
- [x] Dashboard: all approval, verification and notification sections merged into Approval Requests with group filter buttons
- [x] Repeats removed: /hello requests (Messages / Unmatched / Notifications), short payments (shortages / verification), new students in the /access payment list
- [x] Student names and invoice numbers clickable in payment deletion, grading deletion, lesson-booking and message rows
- [x] /access (all-branch password): same area and order, plus Submission Correction Requests and Lesson Bookings Needing Attention
- [x] Correction requests can only be decided by a superadmin or the all-branch password
- [ ] /access still lacks: matching unmatched /hello requests, and invoice cancellation / scanned-amount requests (their steps only exist for a signed-in superadmin; waits on the owner's go-ahead)

## Copy Uniforms & Guards branch settings (16/12/2026)
- [x] Add destination selection and availability / prices / both choices with confirmation and unsaved-change guard
- [x] Transactional server copy validates source and every destination, preserves unselected settings and blocks cross-currency prices
- [x] Unit tests and rollback-only database tests for copy rules and password permissions
- [x] Desktop/mobile browser checks of selection, validation, retry and targeted refresh (simulated writes; real branch settings unchanged)

## Term 3 grading shown under Term 4 (16/12/2026)
- [x] Progress report PDF: grading payment counts only for the grading's own term; 13 Carpe Diem rows corrected (5 wrongly paid, 8 inflated)
- [x] Current belt after each name in the PDF list
- [x] XINYI TAN, KADEN HAO EN KOH, ARRISSA SHI EN TAN entries relabelled Term 3; Ready for grading now works for Term 4
- [x] Term numbers filled for Carpe Diem and Perth terms, auto-filled on save; joined grading lines labelled by the slot's term
- [ ] Waiting on owner: HAILEY (INV-202610-0177) and ACEDEN (INV-202610-0179, 0180) paid extra Foundation steps on 24/10/2026 with no grading entry or result
- [ ] Waiting on owner: Yishun GARY JIN WEI WONG (INV-202610-0150) and EDGAR RAEBEN GEORGE (INV-202610-0153) paid Term 4 grading but Attendance shows no "Grading paid" badge (entries carry no term label)

## Split a term across two staff class products (16/12/2026)
- [x] Give each class line non-overlapping covered weeks and default the second line after the first
- [x] Preserve both products' lesson bookings on create and edit
- [x] Apply full-term early and sibling discounts once across combined class lines; /hello unchanged
- [x] Run focused tests and desktop/mobile browser checks without changing real invoices

## Automatic payment verification and unpaid invoices (17/12/2026)
- [x] Student credit on staff invoices saved as verified Credit; fix 5 existing payments
- [x] Unpaid staff-invoice orders leave "Payments to verify"; order follows its invoice
- [x] Verify refused when no payment covers the invoice
- [x] Tests and browser checks

## Variant selection before collection (17/12/2026)
- [x] Open required variant choices from Collect, then continue to date and signature
- [x] Support package components and staff-invoice lines in the shared variant window
- [x] Keep unverified orders blocked and test desktop/mobile flows with simulated writes

## "Paid" shown on unpaid orders (Payments to verify)
- [x] Order/submission amount labelled Amount / Amount stated; Paid only from recorded payments
- [x] Invoice total, Paid and Balance due on rows with an invoice
- [x] "Matched" renamed "Student matched"
- [x] Fresh check of /access Summary: unpaid orders not listed

## /access immediate motion (18/12/2026)
- [x] Disable decorative transitions and popup animations only on /access, retaining loading effects
- [x] Replace staff settings smooth scrolling without changing other pages; disable the Summary chart's scripted animation
- [x] Verify desktop/mobile collection, invoice and event dialogs, loading effects and motion restoration on leaving /access (simulated responses, no real writes)

## Partial item collection (18/12/2026)
- [x] Per-item records, signature-on-demand and completion-only email
- [x] Invoice number and item checkboxes, immediate saved feedback on both screens
- [x] Rule tests, rollback database check, desktop/mobile workflow checks

## Category coaching pricing (18/12/2026)
- [x] Configurable highest-category coaching fees and atomic authorised event save
- [x] Shared parent checkout and server price validation, preserving old financial records
- [x] Waychamp $120 standard / $60 Kyukpa; tests and desktop/mobile checks

## Paid-sales Report tab (18/12/2026)
- [x] Server report calculation, secure summaries and paginated detail reads
- [x] Cascading Report tab with date/branch filters and clickable records
- [x] Calculation, rollback and desktop/mobile checks

## Hide cancelled competition rows (18/12/2026)
- [x] Shared default exclusion and explicit historical status filter for screen and printing
- [x] Status tests and desktop/mobile checks, including both downloaded print files

## Invoice adjustment comparisons (18/12/2026)
- [x] Shared before/requested/current details and older-request warnings
- [x] Comparison tests and desktop/mobile checks without real approvals

## Shared-transfer allocation notes (18/12/2026)
- [x] Restore Joshua Pah's S$588.60 / S$40.00 split and add cross-invoice notes
- [x] Protect shared proofs during rescan, direct correction and approval
- [x] Run helper, rollback database and desktop/mobile invoice checks

## Superadmin approvals phone app
- [x] Phone app created; card deck, filters, decision sheet, student and invoice summaries
- [x] Cards: overpayments, payment shortages, invoice deletions, payment deletions, discount approvals, invoice requests, payment verification, notifications
- [x] Sign-in screen with superadmin email and password, plus Sign out
- [ ] In-app decisions for adjust/cancel requests, payment verification, discount approval and payment deletion approval (need single database routines first)
- [ ] Before-and-after details on adjustment cards; payment proof image
- [ ] Cards for Students, Staff, Submissions, Messages and Inventory lists
- [ ] Publish the website, then confirm the Android install route

## Staff refund choice for paid-invoice requests
- [x] Staff explicitly choose student-credit refund or no refund on every paid-invoice request path
- [x] Superadmin and all-branch approvals show the staff choice and allow an explicit override
- [x] Preserve requested and final choices separately; keep legacy requests compatible
- [x] Run choice, rollback-only database, desktop/mobile and approvals-phone checks without changing real financial records

## Abandoned /hello checkout
- [x] Trace membership and general checkout invoice creation
- [x] Defer membership creation until atomic payment submission; preserve existing invoices
- [x] Run rollback payment tests and desktop/phone abandonment checks
## Overpayment scan and credit-first flow
- [x] Group shared transfers, flag unallocated proof excess and backfill review requests without changing payments
- [x] Allow branch-scoped overpayment resolution and preserve credit-first behaviour
- [x] Show proof, recorded and overpayment details on invoices and phone approval cards
- [x] Hold /hello payment totals until credit loads and explain excess transfers
- [x] Run regression, rollback and desktop/phone checks
