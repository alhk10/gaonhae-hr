import { computeInvoiceTotals, taxRound } from '@/utils/invoiceTotals';

/** Competition totals: inclusive keeps the entered total (GST extracted like invoices); exclusive adds GST on top. */
export const competitionGstTotals = (amount: number, rate: number, inclusive: boolean) => {
  const base = Math.round(amount * 100) / 100;
  if (rate <= 0) return { gstAmount: 0, totalAmount: base };
  if (inclusive) {
    const t = computeInvoiceTotals(base, 0, rate, true);
    return { gstAmount: t.tax, totalAmount: t.total };
  }
  const gstAmount = taxRound(base * rate);
  return { gstAmount, totalAmount: Math.round((base + gstAmount) * 100) / 100 };
};
