import { addDays, mondayOf, parseIsoDate, toIsoDate } from '@/utils/attendanceWeek';

/** Monday-start weeks covering a term; Week 1 contains the term start date. */
export const termWeeks = (startIso: string, endIso: string): { week: number; start: string; end: string }[] => {
  const out: { week: number; start: string; end: string }[] = [];
  let d = mondayOf(parseIsoDate(startIso));
  while (toIsoDate(d) <= endIso && out.length < 60) {
    out.push({ week: out.length + 1, start: toIsoDate(d), end: toIsoDate(addDays(d, 6)) });
    d = addDays(d, 7);
  }
  return out;
};

/** Week number containing a date, clamped to the term. */
export const weekOfDate = (startIso: string, endIso: string, todayIso: string): number => {
  const weeks = termWeeks(startIso, endIso);
  const hit = weeks.find((w) => todayIso >= w.start && todayIso <= w.end);
  if (hit) return hit.week;
  return todayIso < startIso ? 1 : Math.max(1, weeks.length);
};
