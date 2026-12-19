import { formatDate } from '@/utils/dateFormat';

export interface StripWeek { wk: number; wstart: string; wend: string; paid: boolean; booked: boolean }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** First week not yet paid or on another open invoice (mirrors the SQL insert trigger default). */
export const defaultStartWeek = (weeks: StripWeek[]): number | null =>
  weeks.find((w) => !w.paid && !w.booked)?.wk ?? weeks.find((w) => !w.paid)?.wk ?? null;

/** Teaching weeks covered by a payment of `count` weeks starting at week `startWk` (capped at term end). */
export const coverageRange = (weeks: StripWeek[], startWk: number | null, count: number) => {
  if (startWk == null || !weeks.length) return null;
  const sel = weeks.filter((w) => w.wk >= startWk && w.wk < startWk + Math.max(1, count));
  if (!sel.length) return null;
  return { from: sel[0]!.wk, to: sel[sel.length - 1]!.wk, start: sel[0]!.wstart, end: sel[sel.length - 1]!.wend };
};

/** Month label of a date range, e.g. "Nov–Dec" (uses the Thursday of each end week). */
export const coverageMonths = (startIso: string, endIso: string) => {
  const m = (iso: string, shift: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + shift); return MONTHS[d.getUTCMonth()]; };
  const a = m(startIso, 3), b = m(endIso, -3);
  return a === b ? a : `${a}–${b}`;
};

/** "24/11/2026 – 20/12/2026 (Nov–Dec)" */
export const formatCoverage = (startIso?: string | null, endIso?: string | null) =>
  startIso && endIso ? `${formatDate(startIso)} – ${formatDate(endIso)} (${coverageMonths(startIso, endIso)})` : '';
