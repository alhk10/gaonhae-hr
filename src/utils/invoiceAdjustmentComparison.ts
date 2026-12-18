export interface AdjustmentItem {
  id?: string; isNew?: boolean; product_id?: string; description?: string;
  quantity?: number; unit_price?: number; total_amount?: number; tax_amount?: number;
  discount_type?: string; discount_value?: number; size_variant?: string; color_variant?: string;
  remark?: string; metadata?: Record<string, any> | null;
}
export interface AdjustmentData {
  originalItems?: AdjustmentItem[]; editItems?: AdjustmentItem[]; originalTotal?: number;
  originalTotals?: Record<string, number>; editTotals?: Record<string, number>;
  note?: string; reason?: string; convertOverpaymentToCredit?: boolean; overpaymentAmount?: number;
}
export interface CurrentAdjustmentInvoice {
  id: string; subtotal?: number; tax_amount?: number; discount_amount?: number;
  total_amount?: number; amount_paid?: number; balance_due?: number;
  currency?: string; items?: AdjustmentItem[]; termNames?: Record<string, string>;
}
export const adjustmentCents = (value: unknown): number | null =>
  value == null || value === '' || !Number.isFinite(Number(value)) ? null : Math.round((Number(value) + Number.EPSILON) * 100);
const equal = (a: unknown, b: unknown, numeric = false) => numeric ? adjustmentCents(a) === adjustmentCents(b) : JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export function adjustmentItemChanged(a: AdjustmentItem, b: AdjustmentItem, sharedOnly = false) {
  const fields = ['product_id', 'description', 'quantity', 'unit_price', 'total_amount', 'tax_amount', 'discount_type', 'discount_value', 'size_variant', 'color_variant', 'remark'] as const;
  const numeric = ['quantity', 'unit_price', 'total_amount', 'tax_amount', 'discount_value'];
  if (fields.some(k => (a[k] !== undefined && (!sharedOnly || b[k] !== undefined)) && !equal(a[k], b[k], numeric.includes(k)))) return true;
  return ['term_id', 'coverage_start', 'coverage_end', 'coverage_weeks', 'discount_kind', 'discount_for_item', 'line_discount'].some(k =>
    a.metadata?.[k] !== undefined && b.metadata?.[k] !== undefined && !equal(a.metadata[k], b.metadata[k]));
}
export function adjustmentRows(data: AdjustmentData) {
  const original = Array.isArray(data.originalItems) ? data.originalItems : null;
  const next = Array.isArray(data.editItems) ? data.editItems : [];
  const before = new Map((original || []).map(i => [i.id, i]));
  const kept = new Set(next.filter(i => !i.isNew).map(i => i.id));
  const rows = next.map(item => {
    const old = item.isNew ? undefined : before.get(item.id);
    const kind = !original ? 'unknown' : !old ? 'added' : adjustmentItemChanged(old, item) ? 'changed' : 'same';
    return { kind, before: old, after: item };
  });
  for (const item of original || []) if (!kept.has(item.id)) rows.push({ kind: 'removed', before: item, after: undefined });
  return rows;
}
export function adjustmentSummary(data: AdjustmentData, current?: CurrentAdjustmentInvoice) {
  const before = adjustmentCents(data.originalTotal ?? data.originalTotals?.total);
  const after = adjustmentCents(data.editTotals?.total);
  const paid = adjustmentCents(current?.amount_paid);
  const projected = after !== null && paid !== null ? after - paid : null;
  const totalStale = before !== null && current && adjustmentCents(current.total_amount) !== before;
  const itemsStale = current?.items && data.originalItems && (current.items.length !== data.originalItems.length || data.originalItems.some(old => {
    const item = current.items.find(i => i.id === old.id);
    return !item || adjustmentItemChanged(old, item, true);
  }));
  return { before, after, paid, projected, delta: before === null || after === null ? null : after - before, stale: !!(totalStale || itemsStale) };
}
export function adjustmentRequestOrder(request: { id: string; invoice_id: string }, requests: { id: string; invoice_id: string; action_type: string; created_at: string }[]) {
  const same = requests.filter(r => r.invoice_id === request.invoice_id && r.action_type === 'adjustment').sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  return same.length < 2 ? null : same[0].id === request.id ? 'Latest pending request' : 'Older pending request';
}
