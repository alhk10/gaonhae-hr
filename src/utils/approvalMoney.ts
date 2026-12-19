/**
 * Money figures on approval / verification rows.
 * "Paid" is only ever money recorded against the invoice; the amount on an order or a
 * submission is labelled "Amount" (or "Amount stated" when the payer sent a screenshot).
 */
export interface ApprovalMoneyInput {
  currency?: string | null | undefined;
  /** order or submission amount: what the row is for, not money received */
  amount?: number | null | undefined;
  amountLabel?: string | undefined;
  invoiceTotal?: number | null | undefined;
  /** payments actually recorded on the invoice */
  paid?: number | null | undefined;
  scanned?: number | null | undefined;
  requested?: number | null | undefined;
  requestedLabel?: string | undefined;
  balanceDue?: number | null | undefined;
}

export interface ApprovalMoneyItem { label: string; value: string; tone?: string | undefined }

const fmt = (c: string, n: number) => `${n < 0 ? '−' : ''}${c}${Math.abs(n).toFixed(2)}`;

/** Label for a row's own amount: stated by the payer when there is a screenshot, otherwise just the amount. */
export const rowAmountLabel = (hasProof: boolean) => (hasProof ? 'Amount stated' : 'Amount');

export const approvalMoneyItems = (p: ApprovalMoneyInput): ApprovalMoneyItem[] => {
  const c = p.currency || 'S$';
  const items: ApprovalMoneyItem[] = [];
  if (p.requested != null) items.push({ label: p.requestedLabel || 'Requested', value: fmt(c, Number(p.requested)) });
  if (p.amount != null) items.push({ label: p.amountLabel || 'Amount', value: fmt(c, Number(p.amount)) });
  if (p.invoiceTotal != null) items.push({ label: 'Invoice total', value: fmt(c, Number(p.invoiceTotal)) });
  if (p.paid != null) items.push({ label: 'Paid', value: fmt(c, Number(p.paid)) });
  if (p.scanned != null) items.push({ label: 'Scanned', value: fmt(c, Number(p.scanned)) });
  // The scan is compared with the row's own amount when it has one, otherwise with the recorded payment.
  const base = p.amount != null ? p.amount : p.paid;
  if (p.scanned != null && base != null) {
    const diffCents = Math.round(Number(p.scanned) * 100) - Math.round(Number(base) * 100);
    items.push(diffCents === 0
      ? { label: 'Difference', value: 'Matched', tone: 'text-primary' }
      : diffCents < 0
        ? { label: 'Difference', value: `Short ${fmt(c, -diffCents / 100)}`, tone: 'text-destructive' }
        : { label: 'Difference', value: `Over ${fmt(c, diffCents / 100)}`, tone: 'text-amber-600' });
  }
  if (p.balanceDue != null) items.push({ label: 'Balance due', value: fmt(c, Number(p.balanceDue)), tone: Number(p.balanceDue) > 0.004 ? 'text-destructive' : undefined });
  return items;
};
