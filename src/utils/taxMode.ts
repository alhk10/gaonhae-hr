/** Singapore prices include GST from this date (2027 Term 1); earlier terms add GST on top. */
export const SG_GST_INCLUSIVE_FROM = '2027-01-02';

const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' });

/**
 * Whether prices include GST. `onDate` is the latest term start on the invoice
 * (or the invoice date when no term line). Mirrors SQL `_gst_inclusive`.
 */
export function taxInclusiveFor(country: string | null | undefined, onDate?: string | null): boolean {
  const c = (country || '').toLowerCase();
  if (c === 'australia' || c === 'au') return true;
  if (c === 'singapore' || c === 'sg') {
    const d = (onDate || todayISO()).slice(0, 10);
    const t = todayISO();
    return (d > t ? d : t) >= SG_GST_INCLUSIVE_FROM;
  }
  return false;
}
