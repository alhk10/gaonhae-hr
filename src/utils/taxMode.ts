/** Singapore prices include GST from this date (2027 Term 1); earlier terms add GST on top. */
export const SG_GST_INCLUSIVE_FROM = '2027-01-02';

/** 2027 Term 1 prepayments on/before this date use the existing prices (GST added on top). */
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
    // 2027 Term 1 fees invoiced by 31/12/2026 keep today's prices with GST on top (SQL `_prepay_2027_locked`).
    if (t <= PREPAY_2027_DEADLINE && d < '2027-03-01') return false;
    return (d > t ? d : t) >= SG_GST_INCLUSIVE_FROM;
  }
  return false;
}
