/** Pure report helpers; financial allocation remains server-owned. */
export const REPORT_CATEGORIES = ['Products', 'Classes', 'Grading', 'Competitions', 'Seminars'] as const;
export type ReportCategory = typeof REPORT_CATEGORIES[number];
export type ReportTotal = { currency: string; amount: number; credit: number; pending: number; refund: number; invoices: number; reviews: number };
export type ReportItem = ReportTotal & { category: ReportCategory; group_key: string; group_label: string; item_key: string; item_label: string; quantity: number };
export type ReportRow = { category: ReportCategory; item_id: string; item_key: string; item_label: string; invoice_id: string; invoice_number: string; student_id: string | null; student_name: string; branch_name: string; currency: string; report_date: string | null; held_date: string | null; quantity: number; amount: number; credit: number; pending: number; refund: number; review: string | null };
export type ReportData = { items: ReportItem[]; totals: ReportTotal[]; catalogue: { category: ReportCategory; key: string; label: string }[]; rows: ReportRow[]; count: number };
export function reportMonthRange(offset = 0, now = new Date()) {
  const year = now.getFullYear(), month = now.getMonth() + offset;
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { from: iso(new Date(year, month, 1)), to: iso(new Date(year, month + 1, 0)) };
}
export function reportDateRangeValid(from: string, to: string) {
  const valid = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  return valid(from) && valid(to) && from <= to;
}
export function reportMoney(amount: number, currency: string) {
  return new Intl.NumberFormat('en-SG', { style: 'currency', currency, currencyDisplay: 'code' }).format(Number(amount) || 0);
}
export function reportGroupTotals(items: ReportItem[]): ReportTotal[] {
  const byCurrency = new Map<string, ReportTotal>();
  for (const item of items) {
    const t = byCurrency.get(item.currency) ?? { currency: item.currency, amount: 0, credit: 0, pending: 0, refund: 0, invoices: 0, reviews: 0 };
    for (const key of ['amount', 'credit', 'pending', 'refund'] as const) t[key] = Math.round((t[key] + Number(item[key] || 0)) * 100) / 100;
    byCurrency.set(item.currency, t);
  }
  return [...byCurrency.values()];
}
