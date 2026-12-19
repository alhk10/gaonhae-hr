import React from 'react';
import { adjustmentRows, adjustmentSummary, adjustmentCents, type AdjustmentData, type AdjustmentItem, type CurrentAdjustmentInvoice } from '@/utils/invoiceAdjustmentComparison';
import { formatCurrency } from '@/utils/currencyUtils';
import { formatDate, formatDateTime } from '@/utils/dateFormat';

export default function InvoiceAdjustmentDetails({ data, current, loading, error, onRetry, order, createdAt }: {
  data: AdjustmentData; current?: CurrentAdjustmentInvoice | undefined; loading?: boolean | undefined; error?: boolean | undefined; onRetry?: (() => void) | undefined; order?: string | null | undefined; createdAt: string;
}) {
  const currency = current?.currency;
  const money = (cents: number | null) => cents === null ? 'Not recorded' : currency ? formatCurrency(cents / 100, currency) : `${(cents / 100).toFixed(2)} (currency unavailable)`;
  const amount = (n: unknown) => money(adjustmentCents(n));
  const summary = adjustmentSummary(data, current);
  const rows = adjustmentRows(data);
  const changed = rows.filter(r => r.kind !== 'same');
  const same = rows.filter(r => r.kind === 'same');
  const itemView = (item?: AdjustmentItem) => !item ? '—' : <div className="space-y-0.5 break-words">
    <div>{item.description || 'Item'}</div>
    <div>{item.quantity ?? 'Not recorded'} × {amount(item.unit_price)} = <b>{amount(item.total_amount)}</b></div>
    {item.tax_amount != null && <div>GST: {amount(item.tax_amount)}</div>}
    {item.discount_value != null && <div>Discount: {item.discount_type === 'percentage' ? `${item.discount_value}%` : amount(item.discount_value)}</div>}
    {item.metadata?.["discount_kind"] && <div>Discount type: {item.metadata["discount_kind"]}</div>}
    {(item.size_variant || item.color_variant) && <div>Variant: {[item.size_variant, item.color_variant].filter(Boolean).join(' / ')}</div>}
    {item.metadata?.["term_id"] && <div>Term: {current?.termNames?.[item.metadata["term_id"]] || 'Name unavailable'}</div>}
    {(item.metadata?.["coverage_start"] || item.metadata?.["coverage_end"]) && <div>Coverage: {formatDate(item.metadata["coverage_start"])} – {formatDate(item.metadata["coverage_end"])}</div>}
    {item.metadata?.["coverage_weeks"] && <div>Covered weeks: {item.metadata["coverage_weeks"].join(', ')}</div>}
    {item.remark && <div>Remark: {item.remark}</div>}
  </div>;
  const itemRows = (list: typeof rows) => list.map((r, i) => <div key={i} className="border-t p-2">
    <div className="font-medium capitalize mb-1">{r.kind === 'unknown' ? 'Before not recorded' : r.kind}</div>
    <div className="grid grid-cols-2 gap-3"><div>{itemView(r.before)}</div><div>{itemView(r.after)}</div></div>
  </div>);
  const totals = [
    ['Subtotal', data.originalTotals?.["subtotal"], data.editTotals?.["subtotal"], current?.subtotal],
    ['Discount', data.originalTotals?.["discount"], data.editTotals?.["discount"], current?.discount_amount],
    ['GST', data.originalTotals?.["tax"], data.editTotals?.["tax"], current?.tax_amount],
    ['Invoice total', data.originalTotal ?? data.originalTotals?.["total"], data.editTotals?.["total"], current?.total_amount],
    ['Amount paid', data.originalTotals?.["paid"], undefined, current?.amount_paid],
    ['Balance due', data.originalTotals?.["balanceDue"], data.editTotals?.["balanceDue"], current?.balance_due],
  ];
  return <section aria-label="Adjustment details" className="mt-2 rounded border text-xs font-normal min-w-0">
    <div className="p-2 space-y-1">
      <div className="font-semibold">Requested adjustment · {formatDateTime(createdAt)}</div>
      {order && <div className="text-destructive">{order}. Compare all pending requests before approval.</div>}
      {summary.stale && <div className="text-destructive">Current invoice differs from the saved before snapshot. Review before approval.</div>}
      {loading && <div role="status">Loading current invoice…</div>}
      {(error || (!loading && !current)) && <div role="alert">Current invoice unavailable. <button type="button" className="underline" onClick={onRetry}>Retry comparison</button></div>}
      {data.note && <div className="whitespace-pre-wrap break-words">Requested change: {data.note}</div>}
      {data.reason && <div className="whitespace-pre-wrap break-words">Reason: {data.reason}</div>}
      {data.note && !data.editItems?.length ? <div className="text-muted-foreground">Note-only request: no item changes or revised totals were recorded.</div> : (!Array.isArray(data.editItems) || !data.editItems.length || summary.after === null) && <div className="text-destructive">Structured adjustment details are incomplete; review the request before approval.</div>}
      <div>{summary.delta === null ? 'Total change: Not recorded' : `Total ${summary.delta < 0 ? 'decrease' : 'increase'}: ${money(Math.abs(summary.delta))}`}</div>
    </div>
    <div className="overflow-x-auto"><table className="w-full text-[11px]"><thead className="bg-muted"><tr>{['Amount', 'Before request', 'Requested change', 'Current invoice'].map(h => <th key={h} className="p-1.5 text-left">{h}</th>)}</tr></thead><tbody>
      {totals.map(([label, before, after, now]) => <tr key={String(label)} className="border-t"><th className="p-1.5 text-left">{label}</th><td className="p-1.5 whitespace-nowrap">{amount(before)}</td><td className="p-1.5 whitespace-nowrap">{amount(after)}</td><td className="p-1.5 whitespace-nowrap">{amount(now)}</td></tr>)}
    </tbody></table></div>
    <div className="p-2 border-t space-y-1">
      <div>Projected balance using current amount paid: <b>{money(summary.projected)}</b></div>
      <div className="text-muted-foreground">Historical fields not saved with the request show “Not recorded”. Requested balance is the saved proposal; projected balance uses current payments.</div>
      {data.convertOverpaymentToCredit && <div>Requested overpayment conversion to credit: {amount(data.overpaymentAmount)}. No credit has been created by this preview.</div>}
    </div>
    {rows.length > 0 && <><div className="grid grid-cols-2 gap-3 bg-muted p-2 font-medium"><div>Before request</div><div>Requested change</div></div>{itemRows(changed)}
      {same.length > 0 && <details className="border-t"><summary className="cursor-pointer p-2">Unchanged items ({same.length})</summary>{itemRows(same)}</details>}
      {!data.originalItems && <p className="p-2 text-muted-foreground">Original items were not recorded. Proposed lines are not assumed to be additions.</p>}
    </>}
  </section>;
}
