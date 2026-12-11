# Project architecture
- Canonicalize legacy Perth competition event codes at database writes and frontend read boundaries, without changing competitor grades, so merged events remain visible in PDFs, logs and editing.

- Staff slot capacity uses the shared `slotCapacity` weekday and availability helpers, never display-formatted dates as configuration keys, so calendars and branch moves agree on daily limits.

- Resolve invoice PDFs through the saved active template for each invoice's own branch country, never a generic country fallback, so branding and payment details stay accurate after branch changes.
- Public invoice-detail SECURITY DEFINER functions attach only the matched invoice's country template; `/hello` uses its session-validated invoice list to preserve access checks.
- `/hello` reusable passport photos and Poom/Dan certificates are private `student-photos` objects, uploaded and previewed only after a server-validated recognized-student chat session; competition forms copy authorized images into each submission and save new profile copies only when the default-on switch remains enabled, so later replacements never alter past entries.
- Overpayments queue via `_queue_overpayment` (idempotent `ref`); only superadmin/all-branch resolves via `_overpayment_resolve` (credit self/sibling or pay another invoice).
- Payroll month adjustments (pro-ration, unpaid/excess annual leave, encashment) come from `payrollAdjustmentsService` and are applied through `computeFullTime` in Payroll Processing, so review, bank and CPF steps always agree.

- `/access` branch passwords may map to several branches (`_access_scope` comma list, `_scope_has`); UI keeps one active branch with a switcher.
- Duplicate grading payments (same matched student + grading slot) are blocked by a database insert trigger and resolved by staff via credit conversion, so checks can't be bypassed by branch or name spelling.
- Grading, competition and guards submissions auto-verify in a database trigger only when matched and the scanned amount equals the amount due to the cent; existing auto-invoice triggers then create the invoice, so staff and /hello paths share one rule.
- `/hello` checkouts send a stable `client_ref` to `submit_public_chat_invoice`, which returns the existing invoice for a retry and refuses identical items for the same student within 24 hours.

- Every payment insert/update/delete recalculates its invoice via `recalc_invoice_from_payments` (drafts included; pending payments count toward paid), so auto-verified /hello payments never leave invoices showing outstanding.
- Student class attendance lives only in `lesson_bookings` (one row per student/timeslot/date; requested → booked → attended|absent, or rejected), managed through `/access` Attendance RPCs and `/hello` `hello_submit_lesson_request`; a database trigger charges one entitlement lesson per attended/absent mark and refunds it on unmark/delete, so every path agrees on lesson balances.
- Finance is a per-branch running journal in /access (all-branch password only) built live by `access_branch_journal` from payments, cash credit refunds and manual `branch_journal_entries`; the old double-entry ledger/P&L was removed, so never reintroduce posting calls in invoice/payment services; the separate Branch P&L page (`/branch-profit-loss`) is a manual-entry monthly report only.
- Unresolved payment shortages (scanned proof < recorded amount, pending) count only the scanned amount in `recalc_invoice_from_payments`, and only superadmin (`admin_resolve_payment_shortage`) or the all-branch password (`access_resolve_payment_shortage`, same `_impl_`) resolves them, so invoices never show paid for an underpayment.
- /access staff passwords are managed only via all-branch-password-gated SECURITY DEFINER functions (access_password_*) storing sha256 hashes, so passwords are never readable and branch staff can't alter access.
- Payments auto-verify as a set via `_auto_verify_invoice_payments` (called from the payments sync trigger): when all non-rejected counted amounts equal the invoice total to the cent, pending payments are verified and set to their counted amount, so split payments clear shortages without double counting.
- Poom and Dan are separate grading tracks; Poom→Dan and Dan→Dan conversions happen only through STF conversion products (metadata `conversion_from`/`conversion_to`), checked by `_dan_conversion_check` on invoice lines and mirrored in `src/utils/danConversion.ts`, so grading never silently converts ranks.
- Poom/Dan certificates live in `student_certificates` and are uploaded and scanned only through the `student-certificate` edge function, gated by a staff password scope or a validated /hello session. Approval sets `last_dan_conversion_at` and the student's competition certificate, so wait periods and form auto-fill use verified data.
- Dan > Dan conversion requires the stored `pre_conversion_poom` number to be at least the target Dan (checked in `_dan_conversion_check` and `danConversion.ts`); otherwise the student grades, and passed Dan gradings set `last_dan_conversion_at` so wait periods stay consistent.
- Grading belt outcomes come from the linked fee line "X >> Y" (SQL `_grading_effective_belts`, mirrored in `src/utils/gradingOutcome.ts`); Double adds one belt; combined Foundation lines on one invoice (`_grading_steps`) write one history row per step under a single registration, so each step gets its own certificate.
- GST is always charged on the subtotal after discount (`src/utils/invoiceTotals.ts`); invoice totals display Subtotal > Discount > GST > Total, so printed math matches what is charged.
- ANEXT emails sync via `anext-email-sync` to `bank_transactions`; payments verify only via `reconcile_bank_transaction`/`access_bank_match`, linked through `bank_transaction_payments` (each payment once) with exact cents, ±1 SGT day, a reference or remembered payer (`bank_payer_aliases`); SG external invoices via `_bank_external_candidates`, so wrong transfers can't verify payments. Manual `access_bank_allocate` splits up to the transfer total; leftover stays `partial`.
- Term fee status comes from SQL `_term_coverage` (mirrored by `termCoverage` in `src/utils/termFullyPaid.ts`): weeks paid (line quantity, 4 for the 4-week plan) count forward from the term start or a new joiner's first invoice date (returning students always from term start); a student is paid while today is inside that span, and `_term_payment_status`, `term_payment_statuses` and `student_term_coverage` expose it, so every page agrees.
- Branch-scoped settings RPCs (guards/class pricing, grading slots, studio rental) are thin wrappers that call `_settings_guard(p_password, branch, require_all)` before a revoked `_impl_*` function; company-wide limits need the all-branch password or superadmin, so branch passwords can't change other branches.
- Public catalogue reads use the generated Supabase RPC signature without staff-password arguments, so `/hello` works without an `/access` session.
- Ticking Ready for grading in /access checks term fees via `access_grading_term_fee_status`; staff may set `grading_registrations.fee_override`, which `hello_grading_eligibility` honours, so fee exceptions are explicit and per term.
- Grading fee overrides log to `grading_override_log` (via `access_set_ready_for_grading`), visible to superadmin/all-branch.
- Public branch pickers (/hello, /register, /rental) filter by visitor country via `useLocalBranches` (IP lookup, timezone fallback, 'Show all branches' escape), so families see only their local branches.
- GST/tax is rounded up to the cent via `taxRound` (JS) / `_tax_floor` (SQL, ceil despite name) and payment comparisons use whole cents, so exact payments never show $0.00 overpayments.
- Monthly student counts need `_term_coverage` paid weeks over half the month's lesson weeks.
- Class-fee discounts use `siblingEligible`/`earlyEligible`/`siblingDiscountUsed` in `src/utils/schoolFeePlan.ts` (SQL `sibling_discount_used`), and staff discount overrides are logged via `log_discount_override` into `invoice_discount_override_log`, so every fee path applies the same rules and overrides stay reviewable.
- Multi-branch students: `student_branches` (home = `students.branch_id`); an insert trigger moves invoices home (`issued_at_branch` keeps issuer), entitlements copy `valid_branch_ids` to `branch_scopes`.
- Limited edition items live in `limited_edition_products` (all-branch password via `access_limited_edition_*`), each backed by a `products` row; /hello orders are `guards_purchases` lines keyed `le:<id>:<design>:<size>`, so they share the Uniforms & Guards list, verification and invoicing.
- Grading scorecard options are per branch in `grading_branch_score_settings`, changed only via `access_grading_branch_score_settings_set` (all-branch/superadmin), so branch staff can't alter them.

- Uniforms & Guards / Limited Edition orders are proof-scanned server-side by `scan-payment-proof` (`guards_purchase_ids`) right after submit; `_guards_auto_invoice` trigger invoices verified, matched limited-edition-only carts, so auto-verified orders never wait for staff.
- Branches with `term_fees_external` (partner/school-billed, e.g. Carpe Diem) count as term-fee-paid for grading via `_branch_fees_external` in `hello_grading_eligibility` and `access_grading_term_fee_status`, so /hello and /access agree without per-child class invoices.
- Early Payment and Sibling discounts are separate negative `invoice_items` (Discount category products, `metadata.discount_kind`, `discount_for_item` = class line id), split from the class line by the `_split_line_discounts` insert trigger; /hello amounts are re-checked in `_hello_allowed_discounts` (early: full 10/12-week term by start; sibling: 4+ weeks), so every path shows and validates them the same way.
- Scheduled fee changes live in `product_term_prices` (from year+term, optional branch) and resolve via SQL `_product_term_price`/`get_term_unit_prices`, mirrored by `src/utils/termPrice.ts`; invoice, Pay School Fees and /hello lines use the term price before branch price, so past terms keep old fees.
- Class lines store `metadata.coverage_start/end` (insert trigger defaults to next unpaid weeks); `_term_coverage.paid_today` counts them by date (mirrored in `termCoverage`), so paid status follows the weeks paid for.
- /hello skips paid Foundation; Black Tip: Poom<15, Dan 15+.

- GST-included mode: `taxInclusiveFor` (`src/utils/taxMode.ts`) = SQL `_gst_inclusive` (AU always; SG from 2027 Term 1), so old SG terms keep GST on top.
- Current term: today's, else latest started, else next.
- /access Summary approvals: `access_*_decide` RPCs; Staff on duty: `access_staff_on_duty`; shared seen-state: `notification_seen`.
- Invoice deletions only via `_delete_invoice_with_refund`.
- /access discount/item-refund approvals: `access_invoice_*_decide` RPCs (SQL `_refund_line_item` mirrors `refundLineItem`), so password sessions need no table access.
- Item refunds: `lineRefundGross` = `_line_refund_gross`, capped at total.
- Term weeks run 7 days from term start (`_term_teaching_weeks` = `termWeeks`); breaks skip Mon–Fri (Monday terms) or 7 full days (others).
- `_payments_block_duplicate_autoverify`: same-transfer proofs stay pending.
- 2027 SG membership lives in `student_memberships` (made by `_membership_from_item` on any invoice path; private lessons kept out of class entitlements); 2027 extra early $10 is split by `_split_line_discounts`; Term 1 2027 prepay lock `_prepay_2027_locked` = `taxMode.ts`.
- /hello Pay on unpaid class invoices calls `hello_apply_prepay_discount` (adds early lines on/before term start, removes them after) with a snapshot in `hello_prepay_adjustments`; leaving without paying calls `hello_revert_prepay_discount`, and stale unpaid snapshots revert after 30 min, so invoices never keep an unpaid discount change.
- /hello Pay on a 2027 class invoice or a 2027 term cart prompts the SG membership; invoice adds go through `hello_add_membership_to_invoice` with a `hello_membership_adjustments` row that `hello_revert_prepay_discount`/`_prepay_cleanup` undo (after the prepay revert) when unpaid, so unpaid invoices never keep a membership line.
- `metadata.manual_early` early rows are never auto-changed.
- Early per branch: `earlyDiscountForBranch`=`_early_base`; 2027 extra only Term 1 (`_is_2027_t1`).
- Competition GST is per event (`gst_inclusive`) via `competitionGstTotals`; submissions store gross.
- /access Notices: `access_notice_*` RPCs; /hello reads `get_public_notices`.
