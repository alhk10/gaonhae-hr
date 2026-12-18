import { competitionGstTotals } from './competitionGst';

interface FeeLine {
  key?: string;
  label: string;
  kind?: 'category' | 'other';
  amount: number;
  coaching_amount?: number;
}
interface FeeEvent {
  coaching_pricing_mode?: 'flat' | 'highest_category';
  coaching_amount: number;
  coaching_required: boolean;
  gst_inclusive: boolean;
  extra_lines: FeeLine[];
}

/** Entry fees add up; category coaching is charged once at the highest selected rate. */
export function competitionCoachingQuote(event: FeeEvent, indices: number[], coachingSelected: boolean, rate: number) {
  const selected = [...new Set(indices)].map(i => event.extra_lines[i]).filter(Boolean);
  const categories = selected.filter(l => l.kind !== 'other');
  const categoryMode = event.coaching_pricing_mode === 'highest_category';
  const coachingBase = categoryMode
    ? Math.max(0, ...categories.map(l => Number(l.coaching_amount || 0)))
    : Number(event.coaching_amount || 0);
  const included = coachingSelected || event.coaching_required;
  const coaching = included ? coachingBase : 0;
  const subtotal = Math.round((coaching + selected.reduce((n, l) => n + Number(l.amount), 0)) * 100) / 100;
  const totals = competitionGstTotals(subtotal, rate, event.gst_inclusive);
  const extras = selected.map(l => ({ ...l, amount: Number((Number(l.amount) * (event.gst_inclusive ? 1 : 1 + rate)).toFixed(2)) }));
  // Allocate any aggregate tax-rounding cent to the single coaching line, so invoice lines tally exactly.
  const coachingGross = categoryMode
    ? Math.round((totals.totalAmount - extras.reduce((n, l) => n + l.amount, 0)) * 100) / 100
    : Number((coaching * (event.gst_inclusive ? 1 : 1 + rate)).toFixed(2));
  return { coachingBase, coachingGross, coachingIncluded: included && coachingBase > 0, subtotal, ...totals, extras, hasCategory: categories.length > 0 };
}