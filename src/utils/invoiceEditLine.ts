import { taxRound } from '@/utils/invoiceTotals';

export interface InvoiceEditLineLike {
  quantity: number;
  unit_price: number;
  tax_amount: number;
  total_amount: number;
  metadata?: any;
  tax_inclusive?: boolean | undefined;
  discount_type?: 'percentage' | 'amount' | undefined;
  discount_value?: number | undefined;
}

/** Read both line-discount shapes used by staff-created and /hello invoices. */
export function readInvoiceLineDiscount(metadata: any): { type: 'percentage' | 'amount'; value: number } | null {
  const discount = metadata?.line_discount;
  if (!discount) return null;
  const type = discount.type || discount.discount_type;
  const value = Number(discount.value ?? discount.discount_value ?? 0);
  if (type !== 'percentage' && type !== 'amount') return null;
  return { type, value };
}

export function explicitLineTaxInclusive(metadata: any): boolean | undefined {
  if (typeof metadata?.tax_inclusive === 'boolean') return metadata.tax_inclusive;
  if (typeof metadata?.gst_included === 'boolean') return metadata.gst_included;
  return undefined;
}

const closeMoney = (a: number, b: number) => Math.abs(a - b) < 0.011;

/**
 * Resolve a saved line once, before editing. Explicit metadata wins; otherwise
 * its saved total/tax arithmetic identifies the mode without waiting for terms.
 */
export function savedLineTaxInclusive(line: InvoiceEditLineLike, fallback: boolean): boolean {
  const explicit = explicitLineTaxInclusive(line.metadata);
  if (explicit !== undefined) return explicit;

  const gross = Number(line.quantity) * Number(line.unit_price);
  const discount = readInvoiceLineDiscount(line.metadata);
  const discountAmount = discount?.type === 'percentage'
    ? gross * (discount.value / 100)
    : discount?.value || 0;
  const net = line.metadata?.discount_kind ? gross : Math.max(0, gross - discountAmount);
  const total = Number(line.total_amount);
  const tax = Number(line.tax_amount || 0);
  const matchesInclusive = closeMoney(total, net);
  const matchesExclusive = closeMoney(total, net + tax);
  if (matchesInclusive !== matchesExclusive) return matchesInclusive;
  // Full price plus GST: the discount sits on separate linked Discount rows.
  if (discountAmount > 0 && tax > 0 && closeMoney(total, gross + tax)) return false;
  return fallback;
}

/** Recover a real saved discount without mistaking included GST for one. */
export function inferInvoiceEditDiscount(line: InvoiceEditLineLike, inclusive: boolean, hasLinkedDiscountRows = false) {
  const saved = readInvoiceLineDiscount(line.metadata);
  // The database moves a class line's discount onto linked Discount rows and
  // restores the line to full price; the leftover note must not discount it twice.
  // The same holds for any line still saved at full price: its note was never applied.
  if (saved && !line.metadata?.discount_kind) {
    const full = Number(line.quantity) * Number(line.unit_price);
    const noted = saved.type === 'percentage' ? full * (saved.value / 100) : saved.value;
    const fullTotal = inclusive || line.metadata?.source === 'public_hello_chat' ? full : full + Number(line.tax_amount || 0);
    if ((hasLinkedDiscountRows || noted > 0.02) && closeMoney(Number(line.total_amount), fullTotal)) return { discount_type: 'percentage' as const, discount_value: 0 };
  }
  // A note that no longer reproduces the saved amounts is stale (an approved edit
  // changed the discount): trust the saved total so opening Edit never reprices.
  const stale = !!saved && !line.metadata?.discount_kind && line.metadata?.source !== 'public_hello_chat' && (() => {
    const full = Number(line.quantity) * Number(line.unit_price);
    const noted = saved.type === 'percentage' ? full * (saved.value / 100) : saved.value;
    const net = Math.max(0, full - noted);
    const total = Number(line.total_amount);
    return !closeMoney(total, net) && !closeMoney(total, net + Number(line.tax_amount || 0));
  })();
  if (saved && !stale) return { discount_type: saved.type, discount_value: saved.value };
  if (line.metadata?.discount_kind) return { discount_type: 'percentage' as const, discount_value: 0 };
  // /hello keeps plan discounts on linked Discount rows and total_amount before
  // exclusive GST. Inferring total - tax here would invent a GST-sized discount.
  if (line.metadata?.source === 'public_hello_chat') return { discount_type: 'percentage' as const, discount_value: 0 };

  const gross = Number(line.quantity) * Number(line.unit_price);
  const net = inclusive ? Number(line.total_amount) : Number(line.total_amount) - Number(line.tax_amount || 0);
  if (!(gross > 0) || net >= gross - 0.005) return { discount_type: 'percentage' as const, discount_value: 0 };
  const pct = Math.round((1 - net / gross) * 10000) / 100;
  if (!stale && Math.abs(gross * (1 - pct / 100) - net) < 0.01) return { discount_type: 'percentage' as const, discount_value: pct };
  return { discount_type: 'amount' as const, discount_value: Math.round((gross - net) * 100) / 100 };
}

/** Mirrors hello_apply_prepay_discount for staff-created exclusive class lines. */
export function staffExclusiveLineAfterDiscounts(quantity: number, unitPrice: number, linkedDiscountTotal: number, taxRatePct: number) {
  const gross = Math.round(quantity * unitPrice * 100) / 100;
  const net = Math.max(0, gross + linkedDiscountTotal);
  const tax = taxRound(net * taxRatePct / 100);
  return { gross, net, tax, total: Math.round((gross + tax) * 100) / 100 };
}

/**
 * Total of the saved Discount rows linked to a line that carry no GST of their
 * own: the line's GST is charged after them. Rows added or changed while
 * editing carry their own (negative) GST and are left out.
 */
export function linkedDiscountBase(lines: Array<InvoiceEditLineLike & { id?: string | undefined }>, lineId: string | undefined): number {
  if (!lineId) return 0;
  return lines.reduce((sum, row) => (
    row.metadata?.discount_for_item === lineId && !Number(row.tax_amount || 0)
      ? sum + Number(row.quantity) * Number(row.unit_price)
      : sum
  ), 0);
}

export function recalcInvoiceEditLine<T extends InvoiceEditLineLike>(item: T, taxRatePct: number, fallbackInclusive: boolean, linkedDiscountTotal = 0): T {
  const inclusive = item.tax_inclusive ?? explicitLineTaxInclusive(item.metadata) ?? fallbackInclusive;
  const rate = taxRatePct / 100;
  const gross = item.quantity * item.unit_price;
  const discountAmount = item.discount_type === 'percentage'
    ? gross * ((item.discount_value || 0) / 100)
    : (item.discount_value || 0);
  const net = item.metadata?.discount_kind ? gross : Math.max(0, gross - discountAmount);
  if (inclusive) {
    const lineSubtotal = net / (1 + rate);
    return { ...item, tax_inclusive: true, tax_rate: rate, tax_amount: taxRound(net - lineSubtotal), total_amount: net };
  }
  // /hello stores exclusive lines before GST; its linked Discount rows and the
  // invoice-level GST produce the final total. Staff invoices store GST in total.
  if (item.metadata?.source === 'public_hello_chat') {
    return { ...item, tax_inclusive: false, tax_rate: rate, tax_amount: taxRound(Math.max(0, net + linkedDiscountTotal) * rate), total_amount: net };
  }
  // The line's own discount comes off its total. Discounts held on separate linked
  // Discount rows only lower its GST (see staffExclusiveLineAfterDiscounts).
  const tax = item.metadata?.discount_kind ? taxRound(net * rate) : staffExclusiveLineAfterDiscounts(1, net, linkedDiscountTotal, taxRatePct).tax;
  return { ...item, tax_inclusive: false, tax_rate: rate, tax_amount: tax, total_amount: Math.round((net + tax) * 100) / 100 };
}

/** Supports old exclusive class lines and inclusive membership lines together. */
export function invoiceEditTotals(lines: InvoiceEditLineLike[], fallbackInclusive: boolean) {
  const subtotal = lines.reduce((sum, line) => {
    const inclusive = line.tax_inclusive ?? explicitLineTaxInclusive(line.metadata) ?? fallbackInclusive;
    if (inclusive) return sum + Number(line.total_amount || 0) - Number(line.tax_amount || 0);
    const gross = line.quantity * line.unit_price;
    const discount = line.discount_type === 'percentage'
      ? gross * ((line.discount_value || 0) / 100)
      : (line.discount_value || 0);
    return sum + (line.metadata?.discount_kind ? gross : Math.max(0, gross - discount));
  }, 0);
  const tax = lines.reduce((sum, line) => sum + Number(line.tax_amount || 0), 0);
  // This works for both modes: inclusive subtotal is total - tax; exclusive
  // subtotal is the net before tax. It also supports a mixture on one invoice.
  return { subtotal, tax, total: subtotal + tax };
}

/** Metadata to save for an edited line: its discount note always matches the edit. */
export function editItemMetadata(item: { metadata?: any; discount_type?: string | undefined; discount_value?: number | null | undefined }) {
  if (!('discount_value' in item)) return item.metadata || null;
  const md: any = { ...(item.metadata || {}) };
  delete md.line_discount;
  if (Number(item.discount_value || 0) > 0) md.line_discount = { type: item.discount_type || 'amount', value: Number(item.discount_value) };
  return Object.keys(md).length ? md : null;
}
