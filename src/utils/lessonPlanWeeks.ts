import { addDays, parseIsoDate, toIsoDate } from '@/utils/attendanceWeek';

export interface TermBreak { start_date: string; end_date: string }
export interface TeachingWeek { week: number; start: string; end: string }

/**
 * Teaching weeks of a term, starting on the term's first day (7-day weeks). Weeks whose first five days (Monday terms) or all seven days (other start days) fall inside
 * a break are skipped; the list is capped at totalWeeks when set.
 */
export const termWeeks = (startIso: string, endIso: string, breaks: TermBreak[] = [], totalWeeks?: number | null): TeachingWeek[] => {
  const out: TeachingWeek[] = [];
  let d = parseIsoDate(startIso);
  let guard = 0;
  // Monday terms: a Mon–Fri break skips the week; other start days need the full 7 days
  const span = d.getDay() === 1 ? 4 : 6;
  while (toIsoDate(d) <= endIso && guard++ < 80) {
    const mon = toIsoDate(d), sun = toIsoDate(addDays(d, 6)), fri = toIsoDate(addDays(d, span));
    const from = mon;
    // a break covering the week's first five days skips it
    const to = fri > endIso ? endIso : fri;
    const inBreak = breaks.some((b) => b.start_date <= from && b.end_date >= to);
    if (!inBreak) out.push({ week: out.length + 1, start: mon, end: sun > endIso ? endIso : sun });
    d = addDays(d, 7);
  }
  return totalWeeks && totalWeeks > 0 ? out.slice(0, totalWeeks) : out;
};

/** Week number for a date; break dates map to the next teaching week, clamped to the term. */
export const weekOfDate = (weeks: TeachingWeek[], todayIso: string): number => {
  if (!weeks.length) return 1;
  const hit = weeks.find((w) => todayIso <= w.end);
  return hit ? hit.week : weeks[weeks.length - 1]!.week;
};
