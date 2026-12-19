import { competitionGstTotals } from './competitionGst';

interface FeeLine {
  key?: string | undefined;
  label: string;
  kind?: 'category' | 'other' | undefined;
  amount: number;
  coaching_amount?: number | undefined;
}
interface FeeEvent {
  coaching_pricing_mode?: 'flat' | 'highest_category' | undefined;
  coaching_amount: number;
  coaching_required: boolean;
  gst_inclusive: boolean;
  extra_lines: FeeLine[];
}

/** Entry fees add up; category coaching is charged once at the highest selected rate. */
export function competitionCoachingQuote(event: FeeEvent, indices: number[], coachingSelected: boolean, rate: number) {
  const selected = [...new Set(indices)].map(i => event.extra_lines[i]).filter(Boolean);
  const categories = selected.filter(l => l!.kind !== 'other');
  const categoryMode = event.coaching_pricing_mode === 'highest_category';
  const coachingBase = categoryMode
    ? Math.max(0, ...categories.map(l => Number(l!.coaching_amount || 0)))
    : Number(event.coaching_amount || 0);
  const included = categoryMode || coachingSelected || event.coaching_required;
  const coaching = included ? coachingBase : 0;
  const subtotal = Math.round((coaching + selected.reduce((n, l) => n + Number(l!.amount), 0)) * 100) / 100;
  const totals = competitionGstTotals(subtotal, rate, event.gst_inclusive);
  const extras = selected.map(l => ({ ...l, amount: Number((Number(l!.amount) * (event.gst_inclusive ? 1 : 1 + rate)).toFixed(2)) }));
  // Allocate any aggregate tax-rounding cent to the single coaching line, so invoice lines tally exactly.
  const coachingGross = categoryMode
    ? Math.round((totals.totalAmount - extras.reduce((n, l) => n + l.amount, 0)) * 100) / 100
    : Number((coaching * (event.gst_inclusive ? 1 : 1 + rate)).toFixed(2));
  return { coachingBase, coachingGross, coachingIncluded: included && coachingBase > 0, subtotal, ...totals, extras, hasCategory: categories.length > 0 };
}

/** Display every configured rate, but tick only the highest selected category rate. */
export function competitionCoachingChoices(event: FeeEvent, indices: number[], rate: number) {
  const quote = competitionCoachingQuote(event, indices, true, rate);
  return [...new Set(event.extra_lines.filter(l => l.kind !== 'other').map(l => Number(l.coaching_amount || 0)))]
    .filter(amount => amount > 0).sort((a, b) => a - b)
    .map(amount => {
      const categories = event.extra_lines
        .filter(l => l.kind !== 'other' && Number(l.coaching_amount || 0) === amount)
        .map(l => l.label);
      const kyukpaOnly = categories.length > 0 && categories.every(category => /\b(?:kyukpa|breaking)\b/i.test(category));
      return {
        amount,
        checked: quote.hasCategory && quote.coachingBase === amount,
        categories,
        label: kyukpaOnly ? 'Kyukpa Coaching Fee' : 'Standard Coaching Fee',
      };
    });
}