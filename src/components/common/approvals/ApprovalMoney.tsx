/**
 * Standard money line for every approval / verification card on the
 * Superadmin dashboard and /access Summary: same labels, order and colours.
 * Only figures that are known are shown.
 */
import React from 'react';

export interface ApprovalMoneyProps {
  currency?: 'S$' | 'A$' | string | null;
  invoiceTotal?: number | null;
  paid?: number | null;
  scanned?: number | null;
  /** amount the request is for (discount, refund, overpayment…) */
  requested?: number | null;
  requestedLabel?: string;
  balanceDue?: number | null;
}

const fmt = (c: string, n: number) => `${n < 0 ? '−' : ''}${c}${Math.abs(n).toFixed(2)}`;

export const currencyFor = (country?: string | null) => (String(country || '').toUpperCase().startsWith('AU') ? 'A$' : 'S$');

export const ApprovalMoney: React.FC<ApprovalMoneyProps> = ({ currency, invoiceTotal, paid, scanned, requested, requestedLabel = 'Requested', balanceDue }) => {
  const c = currency || 'S$';
  const items: { label: string; value: string; tone?: string }[] = [];
  if (requested != null) items.push({ label: requestedLabel, value: fmt(c, Number(requested)) });
  if (invoiceTotal != null) items.push({ label: 'Invoice total', value: fmt(c, Number(invoiceTotal)) });
  if (paid != null) items.push({ label: 'Paid', value: fmt(c, Number(paid)) });
  if (scanned != null) items.push({ label: 'Scanned', value: fmt(c, Number(scanned)) });
  if (scanned != null && paid != null) {
    const diffCents = Math.round(Number(scanned) * 100) - Math.round(Number(paid) * 100);
    items.push(diffCents === 0
      ? { label: 'Difference', value: 'Matched', tone: 'text-primary' }
      : diffCents < 0
        ? { label: 'Difference', value: `Short ${fmt(c, -diffCents / 100)}`, tone: 'text-destructive' }
        : { label: 'Difference', value: `Over ${fmt(c, diffCents / 100)}`, tone: 'text-amber-600' });
  }
  if (balanceDue != null) items.push({ label: 'Balance due', value: fmt(c, Number(balanceDue)), tone: Number(balanceDue) > 0.004 ? 'text-destructive' : undefined });
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
      {items.map((i) => (
        <span key={i.label} className="whitespace-nowrap">
          <span className="text-muted-foreground">{i.label} </span>
          <span className={`font-medium ${i.tone || ''}`}>{i.value}</span>
        </span>
      ))}
    </div>
  );
};

export default ApprovalMoney;
