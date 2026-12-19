import { coverageRange, defaultStartWeek, type StripWeek } from '@/utils/coverageWeeks';
import { earlyPaymentDiscountFor, siblingAmountFor } from '@/utils/schoolFeePlan';

export interface SplitCoverageLine {
  id: string;
  weeks: number;
  coverageStart?: string | null | undefined;
  label?: string | undefined;
}

const lineName = (line: SplitCoverageLine) => line.label || 'This class line';
const weekForStart = (weeks: StripWeek[], start: string) => weeks.find((w) => w.wend >= start)?.wk ?? null;

/** Mark weeks already assigned to another class line on the invoice being edited. */
export const overlaySplitCoverage = (weeks: StripWeek[], lines: SplitCoverageLine[]): StripWeek[] => {
  const occupied = new Set<number>();
  for (const line of lines) {
    if (!line.coverageStart) continue;
    const range = coverageRange(weeks, weekForStart(weeks, line.coverageStart), line.weeks);
    if (!range) continue;
    for (let wk = range.from; wk <= range.to; wk += 1) occupied.add(wk);
  }
  return weeks.map((week) => occupied.has(week.wk) ? { ...week, booked: true } : week);
};

export interface SplitCoverageResult {
  /** Resolved first and last teaching-week dates for every resolvable line. */
  starts: Record<string, string>;
  ends: Record<string, string>;
  error?: string | undefined;
}

/**
 * Resolve each line in invoice order. Explicit starts are retained; missing starts
 * use the next week not paid, on another invoice, or assigned to an earlier line.
 */
export const resolveSplitCoverage = (weeks: StripWeek[], lines: SplitCoverageLine[]): SplitCoverageResult => {
  const starts: Record<string, string> = {};
  const ends: Record<string, string> = {};
  if (!weeks.length) {
    for (const line of lines) if (line.coverageStart) starts[line.id] = line.coverageStart;
    return { starts, ends };
  }

  const resolved: SplitCoverageLine[] = [];
  for (const line of lines) {
    const count = Math.max(1, Math.ceil(Number(line.weeks) || 0));
    let start = line.coverageStart || null;
    if (!start) {
      const available = overlaySplitCoverage(weeks, resolved);
      const startWk = defaultStartWeek(available);
      start = weeks.find((w) => w.wk === startWk)?.wstart || null;
    }
    if (!start) return { starts, ends, error: `${lineName(line)} has no available teaching week to start.` };

    const range = coverageRange(weeks, weekForStart(weeks, start), count);
    if (!range || range.to - range.from + 1 < count) {
      return { starts, ends, error: `${lineName(line)} needs ${count} weeks, which would run beyond the end of this term.` };
    }
    const duplicate = resolved.some((other) => {
      if (!other.coverageStart) return false;
      const otherRange = coverageRange(weeks, weekForStart(weeks, other.coverageStart!), Math.max(1, Math.ceil(Number(other.weeks) || 0)));
      return !!otherRange && range.from <= otherRange.to && range.to >= otherRange.from;
    });
    if (duplicate) return { starts, ends, error: `${lineName(line)} overlaps another class line on this invoice. Choose a different starting week.` };

    starts[line.id] = range.start;
    ends[line.id] = range.end;
    resolved.push({ ...line, coverageStart: range.start, weeks: count });
  }
  return { starts, ends };
};

export interface SplitDiscountLine {
  id: string;
  weeks: number;
}

export interface SplitDiscountOptions {
  termWeeks?: number | null | undefined;
  termStartDate?: string | null | undefined;
  /** Full sibling discount available to this student, or 0. */
  siblingAmount?: number | undefined;
  branch?: string | null | undefined;
  now?: Date | undefined;
}

export interface SplitDiscountAmounts {
  early: number;
  sibling: number;
}

const noDiscount = (): SplitDiscountAmounts => ({ early: 0, sibling: 0 });

/**
 * Price discounts for same-term class lines. Once their quantities complete the
 * term, the group receives one full-term allocation on the first class line.
 * Below a full term, retain the existing per-line partial-term rules.
 */
export const splitTermDiscounts = (lines: SplitDiscountLine[], options: SplitDiscountOptions): Record<string, SplitDiscountAmounts> => {
  const result: Record<string, SplitDiscountAmounts> = Object.fromEntries(lines.map((line) => [line.id, noDiscount()]));
  if (!lines.length) return result;
  const termWeeks = Number(options.termWeeks) || null;
  const siblingFull = Math.max(0, Number(options.siblingAmount) || 0);
  const combined = lines.reduce((sum, line) => sum + Math.max(0, Number(line.weeks) || 0), 0);
  const completesTerm = lines.length > 1 && !!termWeeks && combined >= termWeeks;

  if (completesTerm) {
    result[lines[0]!.id] = {
      early: earlyPaymentDiscountFor(options.termStartDate, combined, termWeeks, options.now, options.branch || undefined),
      sibling: siblingAmountFor(combined, termWeeks, siblingFull),
    };
    return result;
  }

  for (const line of lines) {
    const weeks = Math.max(0, Number(line.weeks) || 0);
    result[line.id] = {
      early: earlyPaymentDiscountFor(options.termStartDate, weeks, termWeeks, options.now, options.branch || undefined),
      sibling: siblingAmountFor(weeks, termWeeks, siblingFull),
    };
  }
  return result;
};
