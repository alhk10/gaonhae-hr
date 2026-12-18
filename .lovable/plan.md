# Add shared-transfer notes and correct the duplicated allocation

## Confirmed finding

- One PayNow transfer of **S$628.60** is attached to JOSHUA PAH's INV-202612-0536 and INV-202612-0547.
- The original allocations were **S$588.60** to INV-202612-0536 and **S$40.00** to the membership invoice INV-202612-0547.
- A later rescan followed by **Update payment** changed the first allocation to the screenshot's full S$628.60. INV-202612-0536 now records S$639.50 paid, including its separate S$10.90 credit, against a S$599.50 total.
- Adding a note without restoring the allocation would leave S$40.00 counted twice. This correction will therefore use the requested cross-invoice notes **and** restore the original allocation, without issuing a credit or refund.

## Changes

1. **Correct Joshua's existing records**
   - Restore the PayNow payment on INV-202612-0536 from S$628.60 to **S$588.60**.
   - Preserve the proof's scanned transfer total of S$628.60 and record the correction in `payment_amount_corrections`.
   - Recalculate INV-202612-0536 to **S$599.50 paid**: S$588.60 PayNow plus S$10.90 credit, with a S$0.00 balance.
   - Leave INV-202612-0547 at S$40.00 paid. Do not create another payment, credit, refund, or overpayment request; retain the rejected request as history.

2. **Add the requested invoice cross-reference notes**
   - INV-202612-0536: “Shared PayNow transfer S$628.60: S$588.60 applied to this invoice; S$40.00 also applied to INV-202612-0547.”
   - INV-202612-0547: “Shared PayNow transfer S$628.60: S$40.00 applied to this invoice; S$588.60 also applied to INV-202612-0536.”
   - Preserve existing payment notes and show the concise shared-transfer note in both the `/access` invoice payment preview and the full invoice dialog.

3. **Create these notes automatically for future split checkouts**
   - When one `/hello` transfer is allocated across several invoices, save each payment's allocated amount and the other invoice number(s) after all allocations are inserted.
   - Use the saved transfer and allocation amounts rather than inferring them from display text. Support more than two invoices and whole-cent arithmetic.

4. **Prevent a shared proof from inflating one allocation again**
   - On rescan, find all non-rejected, non-credit payments using the same proof and compare the screenshot total with their combined allocated amount.
   - Keep the full scanned transfer amount on each row, but record the group total, group size and individual allocation in the scan details.
   - For shared proofs, remove the **Update payment to [full transfer]** action and show the shared-allocation explanation instead.
   - Refuse full-transfer amount application in both the immediate all-branch/superadmin path and the later approval path, so an older pending request cannot bypass the rule.
   - Single-invoice rescan corrections retain their existing behavior. Genuine overpayments remain visible and require the existing resolution workflow; this change does not hide them.

5. **Leave unrelated behavior unchanged**
   - No changes to invoice prices, membership entitlements, payment proof images, credits, refunds, bank reconciliation, or `/hello` checkout totals.

## Technical details

- Update `rescanPayment` in `supabase/functions/scan-payment-proof/index.ts` to use shared-proof group totals, as the initial multi-invoice scan already does.
- Update `apply_scanned_payment_amount` and `approve_scanned_payment_amount` with a server-side shared-proof guard; recheck at approval time.
- Update `_impl_pay_public_chat_invoice` to append cross-invoice allocation notes after inserting the payment set.
- Render the shared-transfer note in `InvoicePaymentsList.tsx` and `InvoiceDialog.tsx`; the password-based payment reader already returns `notes`.
- Apply Joshua's correction through an audited migration with explicit payment and invoice IDs, exact cents, and invoice recalculation. No new table is needed.

## Verification

- Add rollback-only SQL tests for an exactly allocated two-invoice transfer, a transfer across more than two invoices, a single-invoice correction, and attempted full-total application through both direct and approval paths.
- Confirm exact shared allocations do not create an overpayment request, while a genuine excess still does.
- Add focused frontend tests for shared-note wording and suppression of the full-transfer update button.
- Check desktop and mobile invoice views with simulated shared and single-invoice payments.
- After the correction, read both real invoices and payments back: combined non-credit allocations must equal S$628.60, INV-202612-0536 must show S$599.50 paid and S$0.00 balance, and INV-202612-0547 must remain S$40.00 paid with no new credit.
- Review the latest build result before completion.
