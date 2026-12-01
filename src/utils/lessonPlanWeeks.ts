import { addDays, mondayOf, parseIsoDate, toIsoDate } from '@/utils/attendanceWeek';

export interface TermBreak { start_date: string; end_date: string }
export interface TeachingWeek { week: number; start: string; end: string }

/**
 * Teaching weeks of a term (Monday-start). Weeks whose weekday term days all fall inside
 * a break are skipped; the list is capped at totalWeeks when set.
 */
export const termWeeks = (startIso: string, endIso: string, breaks: TermBreak[] = [], totalWeeks?: number | null): TeachingWeek[] => {
  const out: TeachingWeek[] = [];
  let d = mondayOf(parseIsoDate(startIso));
  let guard = 0;
  while (toIsoDate(d) <= endIso && guard++ < 80) {
    const mon = toIsoDate(d), sun = toIsoDate(addDays(d, 6)), fri = toIsoDate(addDays(d, 4));
    const from = mon < startIso ? startIso : mon;
    // a break covering the week's Mon–Fri (school holiday incl. surrounding weekend) skips it
    const to = fri > endIso ? endIso : fri;
    const inBreak = breaks.some((b) => b.start_date <= from && b.end_date >= to);
    if (!inBreak) out.push({ week: out.length + 1, start: mon, end: sun });
    d = addDays(d, 7);
  }
  return totalWeeks && totalWeeks > 0 ? out.slice(0, totalWeeks) : out;
};

/** Week number for a date; break dates map to the next teaching week, clamped to the term. */
export const weekOfDate = (weeks: TeachingWeek[], todayIso: string): number => {
  if (!weeks.length) return 1;
  const hit = weeks.find((w) => todayIso <= w.end);
  return hit ? hit.week : weeks[weeks.length - 1].week;
};
