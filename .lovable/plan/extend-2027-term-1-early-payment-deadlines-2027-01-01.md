# Extend 2027 Term 1 early-payment deadlines

## Agreed rules
- Extend the additional S$10 2027 Term 1 early-payment discount through **04/01/2027 inclusive, Singapore time**.
- Make a one-time exception for the usual early-payment discount for the same term through **04/01/2027 inclusive**. Other terms keep their normal term-start deadline.
- Keep full-term eligibility (10 or 12 weeks), existing branch amounts and sibling rules unchanged. The usual discount remains S$5 at Yishun and S$10 at other applicable branches; the additional discount remains S$10.
- Do not extend the 2026 price/GST lock. New 2027 prices and GST rules remain separate; saved invoices retain their saved pricing and tax mode.
- For the three identified invoices paid on 01/01/2027, record the missing extra discount through the authorised invoice-adjustment process and send the resulting overpayment for credit approval. Do not issue student credits automatically.

## Verified findings
The frontend helper still uses 31/12/2026 for the additional discount and term start for the usual discount. The live `_hello_allowed_discounts` function has the same two restrictions; `hello_apply_prepay_discount` also adds/removes discount lines based on these dates. Updating the extra date alone would still lose both discounts after term start.

The invoice audit on 01/01/2027 identifies **3 paid invoices directly affected and 42 open candidate invoices**. Open candidates qualify only if the required full-term payment is completed by the deadline; their balances must not all be reduced unconditionally. Another 46 older settled invoices have absent or smaller separate discount lines, but this is not proof of an error because some discounts may be embedded. Leave those older transactions unchanged.

## Implementation order
1. Introduce matching date eligibility in the shared frontend helpers and SQL: the extra deadline is 04/01/2027; the usual deadline for 2027 Term 1 is no earlier than 04/01/2027. Use Singapore calendar dates consistently, including the midnight boundary.
2. Apply it to `/hello` new-term quotes, checkout validation and existing-invoice prepayment adjustments, and staff invoice creation/editing. Preserve the staff-only split-class full-term rule. Prevent adding the extra discount twice when the usual discount already exists; keep manual overrides intact.
3. Retain existing checkout snapshots and abandonment/revert safeguards. After the deadline, do not leave unpaid temporary discounts attached. Do not alter a completed eligible payment just because it is viewed later.
4. Re-query the affected invoices immediately before adjustments. For the three paid January invoices below, follow existing paid-invoice authorisation, add only the missing S$10 discount with a dated audit reason, recalculate using saved tax mode, and preserve all payment amounts, references and proofs. Queue the resulting excess once for the existing branch, all-branch password or superadmin credit approval flow. Credit remains first for future payments.
5. Handle partially paid candidates explicitly: preserve recorded payments, assess eligibility and the outstanding amount without losing the additional discount solely because a payment already exists. Do not grant discounts to an incomplete full-term payment after the cutoff. Preview any persistent financial adjustment through the existing authorisation flow.
6. Return the final invoice-by-invoice report: applied, awaiting adjustment approval, awaiting credit approval, eligible if paid by deadline, unchanged, or excluded, with before/after totals and reasons. Do not treat the older settled review candidates as automatically affected.

## Three paid invoices to adjust
All three have a saved balance of S$0 and no separate additional 2027 early discount. Expected reduction is S$10 each, subject to rechecking for intervening adjustments.

| Invoice | Student | Branch | Saved total | Expected total | Credit awaiting approval |
|---|---|---|---:|---:|---:|
| INV-202701-0002 | DARREN SNG | Yishun | S$570.00 | S$560.00 | S$10.00 |
| INV-202701-0003 | ZAVIER SNG | Yishun | S$580.00 | S$570.00 | S$10.00 |
| INV-202701-0004 | FARHAN SHAIKH | Kembangan | S$530.00 | S$520.00 | S$10.00 |

## All 42 open candidate invoices
These are potential beneficiaries, not already-approved changes. Existing embedded, manual or partial discount amounts need checking before adding anything.

| Invoice | Student | Branch | Status | Saved balance |
|---|---|---|---|---:|
| INV-202612-0066 | LEVI KAMENITZ | Balmoral | draft | S$615.85 |
| INV-202612-0067 | ASHER KAMENITZ | Balmoral | draft | S$632.20 |
| INV-202612-0068 | AVA SHAH | Balmoral | draft | S$615.85 |
| INV-202612-0069 | EVAN SHAH | Balmoral | draft | S$844.75 |
| INV-202612-0070 | SEAN SHAH | Balmoral | draft | S$844.75 |
| INV-202612-0071 | AMAL SIANA KARAMAT | Balmoral | draft | S$615.85 |
| INV-202612-0072 | GIAN AHRYS KARAMAT | Balmoral | draft | S$615.85 |
| INV-202612-0081 | CHARLES MASTEN ANDRE' MILLEREAU | Balmoral | draft | S$599.50 |
| INV-202612-0082 | LANA ATALANTE MILLEREAU | Balmoral | draft | S$599.50 |
| INV-202612-0092 | YONG ZI QI | Balmoral | draft | S$632.20 |
| INV-202612-0093 | EMMA VAUTRIN | Balmoral | draft | S$861.10 |
| INV-202612-0094 | EDWIN VAUTRIN | Balmoral | draft | S$861.10 |
| INV-202612-0103 | RAFFI HOBBS | Balmoral | draft | S$555.90 |
| INV-202612-0104 | WILLOW MARKOWITZ | Balmoral | draft | S$555.90 |
| INV-202612-0114 | OLIVER TAN | Balmoral | draft | S$637.65 |
| INV-202612-0115 | ZANDER ANG | Balmoral | draft | S$555.90 |
| INV-202612-0118 | ELIZABETH SOHN | Balmoral | draft | S$604.95 |
| INV-202612-0121 | AARI SANJIV | Balmoral | unpaid | S$585.00 |
| INV-202612-0122 | URIEL BARNAY | Balmoral | draft | S$637.65 |
| INV-202612-0131 | CHLOE JONGYINDEE | Balmoral | draft | S$637.65 |
| INV-202612-0136 | JUNSEI LAU | Balmoral | draft | S$637.65 |
| INV-202612-0141 | NOAH TAY | Balmoral | draft | S$604.95 |
| INV-202612-0142 | JAMIE  ZIJING CHEN | Balmoral | draft | S$637.65 |
| INV-202612-0152 | EIJI SHIMOKAWA | Balmoral | unpaid | S$637.65 |
| INV-202612-0155 | OLIVER LOCK | Balmoral | draft | S$637.65 |
| INV-202612-0157 | JUNRUI ELIJAH KOH | Balmoral | unpaid | S$626.75 |
| INV-202612-0162 | LEON MICHEL CHU | Balmoral | draft | S$604.95 |
| INV-202612-0174 | JULIAN YEO | Balmoral | draft | S$621.30 |
| INV-202612-0181 | ARTHUR QUEK BOON YEW | Balmoral | draft | S$621.30 |
| INV-202612-0186 | YILONG YUAN | Balmoral | draft | S$637.65 |
| INV-202612-0191 | CHOI HOECHANG | Balmoral | draft | S$621.30 |
| INV-202612-0193 | LUCAS BENJAMIN OOI | Balmoral | draft | S$654.00 |
| INV-202612-0194 | KAR YEE TEOH | Balmoral | draft | S$654.00 |
| INV-202612-0196 | PÉTRIC ETHAN | Balmoral | draft | S$866.55 |
| INV-202612-0199 | ALEXIS SCHAICKE | Balmoral | draft | S$882.90 |
| INV-202612-0224 | SERENA SUHRIN MA | Balmoral | draft | S$604.95 |
| INV-202701-0006 | VILJAMI SCHWAB | Balmoral | partially_paid | S$639.10 |
| INV-202612-0453 | ROYCE WEE | Bukit Merah | partially_paid | S$65.40 |
| INV-202612-0477 | YING RUI CHEOK | Bukit Merah | draft | S$463.25 |
| INV-202612-0478 | YING ZE CHEOK | Bukit Merah | draft | S$463.25 |
| INV-202612-0658 | KISLAY GUPTA | Bukit Merah | draft | S$463.25 |
| INV-202612-0659 | KAUSTUBH GUPTA | Bukit Merah | draft | S$463.25 |

## Technical details and safeguards
- Update `schoolFeePlan.ts` (`EARLY_2027_DEADLINE`, `earlyPaymentDiscountFor`, `earlyEligible`), their staff/split-term consumers, `_hello_allowed_discounts` and `hello_apply_prepay_discount` through the migration tool. Inspect all other live date-dependent callers before editing; do not change the unrelated `_prepay_2027_locked` price lock.
- Keep discounts as distinct negative lines linked to their class line and term. Use existing invoice/credit approval records and stable adjustment references rather than a new credit system or table.
- Use the existing `_queue_overpayment`/approval flow, checking existing invoice- and scan-level requests and credits so a discounted payment cannot create two credits. Never change the proof scan to manufacture an overpayment.
- Retain session validation, branch scope and superadmin approval requirements. No wider table access is proposed.

## Verification
- Frontend and SQL regression cases for 31/12/2026, 01/01/2027, 02/01/2027, 03/01/2027, 04/01/2027 and 05/01/2027, plus the Singapore midnight boundary.
- Expected combined early amounts through 04/01: S$20 for a normal applicable branch, S$15 for Yishun. The extra stops on 05/01; normal eligibility thereafter uses the term's usual deadline.
- Non-Term-1 terms, incomplete 4-week plans and unsupported term lengths do not acquire this exception. Existing sibling discounts, membership prices and the 2027 pricing/GST boundary remain unchanged.
- Exercise new checkout, existing unpaid invoice, usual-discount-already-present, staff edit, split-term classes, partial payment, abandoned checkout, retry and delayed verification paths.
- Verify the three paid adjustments leave payment histories intact, produce a single S$10 approval request per invoice and issue no credit before approval; repeat execution must be harmless.
- Check affected desktop/phone screens, focused tests and build checks. Use rollback SQL tests for financial changes before applying to the identified live records.
