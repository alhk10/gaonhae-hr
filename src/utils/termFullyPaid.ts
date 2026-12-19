/**
 * Mirrors SQL `_term_paid_weeks` / `_term_required_weeks`: each class line covers
 * its quantity in weeks (4 for the 4-week plan); a term is fully paid only when
 * paid weeks cover the weeks left in the term on the first invoice date.
 */
export const isTermFullyPaid = (
  lines: { plan?: string | null | undefined; weeks?: number | null | undefined; quantity?: number | null | undefined }[],
  requiredWeeks: number,
): boolean => {
  const paid = lines.reduce(
    (s, l) => s + (l.weeks ?? (l.plan === 'four_weeks' ? 4 : Math.ceil(l.quantity ?? 0))),
    0,
  );
  return lines.length > 0 && paid >= Math.max(1, requiredWeeks);
};

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Mirrors SQL `_term_coverage`: lines with a recorded period count by its dates; other weeks paid count forward from the term start (or
 * the first invoice date for new late joiners; returning students always count from term start). Paid while today is inside that span.
 * Grading needs 50% of the term's weeks paid; late joiners need any weeks.
 */
export const termCoverage = (o: {
  termStart: string; termEnd: string; termWeeks: number; firstInvoiceDate: string | null; returningStudent?: boolean | undefined;
  paidWeeks: number; today: string;
  /** Paid lines with a recorded period (metadata coverage_start/end); their weeks are also in paidWeeks. */
  ranges?: { start: string; end: string; weeks: number }[] | undefined;
}) => {
  const ranges = o.ranges || [];
  const legacy = o.paidWeeks - ranges.reduce((s, r) => s + r.weeks, 0);
  const rmax = ranges.reduce<string | null>((m, r) => (!m || r.end > m ? r.end : m), null);
  const late = !o.returningStudent && !!o.firstInvoiceDate && o.firstInvoiceDate > o.termStart;
  const from = late ? (o.firstInvoiceDate! < o.termEnd ? o.firstInvoiceDate! : o.termEnd) : o.termStart;
  const span = (Date.parse(o.termEnd) - Date.parse(from)) / DAY + 1;
  const required = Math.max(1, Math.min(o.termWeeks, Math.ceil(span / 7)));
  const fullyPaid = o.paidWeeks > 0 && o.paidWeeks >= required;
  let coveredUntil: string | null = null;
  const legacyEnd = legacy > 0 ? (() => { const e = iso(new Date(Date.parse(from) + (legacy * 7 - 1) * DAY)); return e > o.termEnd ? o.termEnd : e; })() : null;
  if (o.paidWeeks > 0) {
    coveredUntil = fullyPaid ? o.termEnd : [legacyEnd, rmax && rmax > o.termEnd ? o.termEnd : rmax].filter(Boolean).sort().pop() || null;
  }
  return {
    requiredWeeks: required,
    remainingWeeks: Math.max(0, required - o.paidWeeks),
    fullyPaid,
    coveredUntil,
    isLateJoiner: late,
    paidToday: o.paidWeeks > 0 && (fullyPaid || (!!legacyEnd && o.today <= legacyEnd) || ranges.some((r) => o.today >= r.start && o.today <= r.end)),
    gradingEligible: (late && o.paidWeeks > 0) || o.paidWeeks >= Math.ceil(o.termWeeks * 0.5),
  };
};
