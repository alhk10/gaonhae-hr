/**
 * What a line-item refund should credit. Mirrors SQL `_line_refund_gross`.
 * - tax_rate < 1 (fraction format): total_amount already includes GST.
 * - Discounts inside the line (`customer_line_total` below total) or linked
 *   Discount lines are taken off once.
 * Returns the gross amount for the full line (before quantity proration).
 */
export interface RefundLineInput {
  unitPrice: number; quantity: number; taxRate: number; taxAmount: number; totalAmount: number;
  customerLineTotal?: number | null | undefined; linkedDiscountTotal?: number | undefined; // linked discounts are negative
}
const r2 = (n: number) => Math.round(n * 100) / 100;
export function lineRefundGross(i: RefundLineInput): number {
  const disc = Math.min(0, i.linkedDiscountTotal || 0);
  const list = r2(i.unitPrice * i.quantity);
  if (i.taxRate > 0 && i.taxRate < 1) {
    const base = r2(i.totalAmount - i.taxAmount);
    // Discount already folded into the base when the base is below list price.
    const net = Math.abs(base - list) < 0.05 && disc < 0 ? Math.max(0, base + disc) : base;
    return Math.abs(net - base) < 0.005 ? r2(i.totalAmount) : r2(net * (1 + i.taxRate));
  }
  // A discount is taken off once: the linked Discount rows or the saved customer
  // line total (which may already be net of those rows), whichever is lower.
  let base = i.totalAmount + disc;
  if (i.customerLineTotal != null && i.customerLineTotal < base) base = i.customerLineTotal;
  return r2(Math.max(0, base) + i.taxAmount);
}
export function capRefund(amount: number, invoicePaid: number, alreadyCredited: number): number {
  return r2(Math.max(0, Math.min(amount, invoicePaid - alreadyCredited)));
}

/** Discount rows (`metadata.discount_for_item`) follow their class line and are never refunded by themselves. */
export const isLinkedDiscountRow = (item: any): boolean => !!item?.metadata?.discount_for_item;
/** Sum of the not-yet-refunded Discount rows linked to a line (negative). */
export function linkedDiscountTotal(items: any[], lineId: string): number {
  return (items || []).filter(d => d?.metadata?.discount_for_item === lineId && d?.metadata?.refunded !== true)
    .reduce((s, d) => s + Number(d.total_amount || 0), 0);
}
/** Credit for refunding `refundQty` of a line, as the database will issue it (before the invoice cap). */
export function lineRefundCredit(item: any, items: any[], refundQty: number): number {
  const qty = Math.max(1, Number(item?.quantity) || 1);
  const cust = item?.metadata?.customer_line_total;
  const gross = lineRefundGross({
    unitPrice: Number(item?.unit_price || 0), quantity: qty, taxRate: Number(item?.tax_rate ?? 0) || 0,
    taxAmount: Number(item?.tax_amount || 0), totalAmount: Number(item?.total_amount || 0),
    customerLineTotal: cust != null && cust !== '' ? Number(cust) : null,
    linkedDiscountTotal: linkedDiscountTotal(items, item?.id),
  });
  return r2((gross / qty) * Math.min(Math.max(0, refundQty), qty));
}
