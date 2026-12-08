/**
 * What a line-item refund should credit. Mirrors SQL `_line_refund_amount`.
 * - tax_rate < 1 (fraction format): total_amount already includes GST.
 * - Discounts inside the line (`customer_line_total` below total) or linked
 *   Discount lines are taken off once.
 * Returns the gross amount for the full line (before quantity proration).
 */
export interface RefundLineInput {
  unitPrice: number; quantity: number; taxRate: number; taxAmount: number; totalAmount: number;
  customerLineTotal?: number | null; linkedDiscountTotal?: number; // linked discounts are negative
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
  let base = i.totalAmount;
  if (i.customerLineTotal != null && i.customerLineTotal < base) base = i.customerLineTotal;
  base = Math.max(0, base + disc);
  return r2(base + i.taxAmount);
}
export function capRefund(amount: number, invoicePaid: number, alreadyCredited: number): number {
  return r2(Math.max(0, Math.min(amount, invoicePaid - alreadyCredited)));
}
