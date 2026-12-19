import { taxRound } from '@/utils/invoiceTotals';

/** 2027 Annual Membership (Singapore). Mirrors SQL `_membership_price`. Prices include GST. */
export type MembershipTier = 'basic' | 'silver' | 'gold' | 'platinum';
export const MEMBERSHIP_TIERS: { tier: MembershipTier; label: string; price: number; lessons: number; perk: string }[] = [
  { tier: 'basic', label: 'Basic', price: 40, lessons: 0, perk: 'Annual membership' },
  { tier: 'silver', label: 'Silver', price: 100, lessons: 1, perk: 'Basic + 1 private lesson within the first term' },
  { tier: 'gold', label: 'Gold', price: 150, lessons: 2, perk: 'Basic + 2 private lessons within the first 2 terms' },
  { tier: 'platinum', label: 'Platinum', price: 200, lessons: 4, perk: 'Basic + 4 private lessons within the year' },
];

export interface HelloMembershipOffer {
  eligible: boolean;
  needs_payment?: boolean | undefined;
  paid?: boolean | undefined;
  exempt?: boolean | undefined;
  open_invoice_id?: string | undefined;
  open_invoice_number?: string | undefined;
  open_balance_due?: number | undefined;
  options?: { tier: MembershipTier; price: number; product_id?: string | undefined; product_name?: string | undefined }[] | undefined;
}

export type MembershipPaymentAction =
  | { kind: 'hidden' }
  | { kind: 'choose' }
  | { kind: 'open'; invoiceId: string };

/** The menu's payment action is separate from `eligible`, which controls the checkout prompt. */
export const membershipPaymentAction = (offer?: HelloMembershipOffer | null): MembershipPaymentAction => {
  if (!offer || offer.paid || offer.exempt || offer.needs_payment !== true) return { kind: 'hidden' };
  if (offer.open_invoice_id) return { kind: 'open', invoiceId: offer.open_invoice_id };
  return offer.options?.length ? { kind: 'choose' } : { kind: 'hidden' };
};

/** Basic is $10 per 2027 term not yet ended (max $40); other tiers are full price. */
export const membershipPrice = (tier: MembershipTier, termEnds: string[], todayIso: string): number => {
  const t = MEMBERSHIP_TIERS.find((x) => x.tier === tier);
  if (!t) return 0;
  if (tier !== 'basic') return t.price;
  let n = termEnds.filter((e) => e >= todayIso).length;
  if (n === 0 && todayIso < '2027-01-01') n = 4;
  return 10 * Math.min(Math.max(n, 1), 4);
};

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * /hello cart totals, mirroring SQL `submit_public_chat_invoice`: membership lines are always
 * GST-included, even when the rest of the cart has GST added on top.
 * `gstShown` is the GST added on top (what the breakdown lists); `gst` is all GST in the total.
 */
export const helloCartTotals = (lines: { amount: number; gstIncluded?: boolean | undefined }[], rate: number, inclusive: boolean) => {
  const all = lines.reduce((s, l) => s + l.amount, 0);
  if (inclusive || rate <= 0) {
    const gst = rate > 0 ? taxRound(all - all / (1 + rate)) : 0;
    return { gst, gstShown: gst, total: r2(all) };
  }
  const excl = lines.filter((l) => !l.gstIncluded).reduce((s, l) => s + l.amount, 0);
  const incl = lines.filter((l) => l.gstIncluded);
  const added = taxRound(excl * rate);
  const inside = incl.reduce((s, l) => s + r2(l.amount - r2(l.amount / (1 + rate))), 0);
  return { gst: r2(added + inside), gstShown: added, total: r2(excl + added + incl.reduce((s, l) => s + l.amount, 0)) };
};

/** Flags a membership whose charged amount (GST included) differs from the price list; null list = staff-entered (Morley). */
export const membershipPriceFlag = (charged: number | null, list: number | null): 'over' | 'under' | 'waived' | null => {
  if (charged == null) return null;
  if (Number(charged) === 0) return 'waived';
  if (list == null) return null;
  const d = r2(Number(charged) - Number(list));
  return d > 0.005 ? 'over' : d < -0.005 ? 'under' : null;
};

/** Catalogue-owned Singapore 2027 memberships keep their listed gross price. */
export const sgMembershipIncluded = (metadata: any, country?: string | null): boolean =>
  country?.toLowerCase() === 'singapore' && !!metadata?.membership_tier && Number(metadata?.membership_year) === 2027;

/** Staff preview and save share per-line tax modes; an invoice-wide override affects non-membership lines only. */
export function staffInvoiceTotals(lines: { amount: number; productMetadata?: any }[], rate: number, inclusive: boolean, country?: string | null) {
  const calculated = lines.map(line => {
    const included = inclusive || sgMembershipIncluded(line.productMetadata, country);
    const amount = r2(line.amount);
    const tax = taxRound(included ? amount - amount / (1 + rate) : amount * rate);
    return { included, tax, subtotal: included ? r2(amount - tax) : amount, total: included ? amount : r2(amount + tax) };
  });
  return {
    lines: calculated,
    subtotal: r2(calculated.reduce((sum, l) => sum + l.subtotal, 0)),
    taxAmount: r2(calculated.reduce((sum, l) => sum + l.tax, 0)),
    total: r2(calculated.reduce((sum, l) => sum + l.total, 0)),
  };
}
