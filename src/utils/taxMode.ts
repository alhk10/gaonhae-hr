/** Singapore prices include GST from this date (2027 Term 1); earlier terms add GST on top. */
export const SG_GST_INCLUSIVE_FROM = '2027-01-02';

/** All future-term prepayments on/before this date use existing prices with GST on top. */
export const PREPAY_2027_DEADLINE = '2026-12-31';

const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });

/**
 * Whether prices include GST. `onDate` is the latest term start on the invoice
 * (or the invoice date when no term line). Mirrors SQL `_gst_inclusive`.
 */
export function taxInclusiveFor(country: string | null | undefined, onDate?: string | null, today?: string): boolean {
  const c = (country || '').toLowerCase();
  if (c === 'australia' || c === 'au') return true;
  if (c === 'singapore' || c === 'sg') {
    const t = today || todayISO();
    const d = (onDate || t).slice(0, 10);
    // Every future term invoiced in 2026 keeps 2026 prices with GST on top.
    if (t <= PREPAY_2027_DEADLINE) return false;
    return (d > t ? d : t) >= SG_GST_INCLUSIVE_FROM;
  }
  return false;
}
