// Mirrors payroll_internal.leave_working_dates: leave days are working days of each month's own
// working week, excluding public holidays. The database repeats these checks when saving.
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export const weekLabel = (week: number[]) =>
  [...week].sort((a, b) => a - b).map(d => WEEKDAYS[d]?.slice(0, 3) ?? '').filter(Boolean).join(', ');

export interface LeaveDayPlan { missingMonths: string[]; days: number; }

/** savedWeek returns the week already saved for a YYYY-MM month, or null; fallback is the week being entered. */
export function leaveDayPlan(start: string, end: string, savedWeek: (month: string) => number[] | null, fallback: number[] | null, holidays: ReadonlySet<string>): LeaveDayPlan {
  const missing = new Set<string>(); let days = 0;
  const from = Date.parse(start); const to = Date.parse(end);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > 366 * 86400000) return { missingMonths: [], days: 0 };
  for (let t = from; t <= to; t += 86400000) {
    const date = new Date(t); const iso = date.toISOString().slice(0, 10); const month = iso.slice(0, 7);
    const saved = savedWeek(month);
    if (!saved?.length) missing.add(month);
    const week = saved?.length ? saved : fallback;
    if (week?.includes(date.getUTCDay()) && !holidays.has(iso)) days += 1;
  }
  return { missingMonths: [...missing].sort(), days };
}

export interface BulkLeaveResult {
  employee_id: string; name: string | null; days: number; annual_days: number; unpaid_days: number;
  needs_week: boolean; skipped_reason: string | null;
}

const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** One short line per employee for the bulk leave preview and summary. */
export function bulkLeaveLine(r: BulkLeaveResult, type: string): string {
  if (r.skipped_reason) return r.skipped_reason;
  if (type !== 'Annual Leave') return plural(r.days);
  if (r.unpaid_days === 0) return `${r.annual_days} annual`;
  if (r.annual_days === 0) return `${r.unpaid_days} no-pay`;
  return `${r.annual_days} annual, ${r.unpaid_days} no-pay`;
}

export function bulkLeaveTotals(results: BulkLeaveResult[]) {
  const saved = results.filter(r => !r.skipped_reason);
  return {
    saved, skipped: results.filter(r => r.skipped_reason),
    unpaidStaff: saved.filter(r => r.unpaid_days > 0),
    unpaidDays: saved.reduce((s, r) => s + r.unpaid_days, 0),
  };
}
