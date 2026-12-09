/** 2027 Annual Membership (Singapore). Mirrors SQL `_membership_price`. Prices include GST. */
export type MembershipTier = 'basic' | 'silver' | 'gold' | 'platinum';
export const MEMBERSHIP_TIERS: { tier: MembershipTier; label: string; price: number; lessons: number; perk: string }[] = [
  { tier: 'basic', label: 'Basic', price: 40, lessons: 0, perk: 'Annual membership' },
  { tier: 'silver', label: 'Silver', price: 100, lessons: 1, perk: 'Basic + 1 private lesson within the first term' },
  { tier: 'gold', label: 'Gold', price: 150, lessons: 2, perk: 'Basic + 2 private lessons within the first 2 terms' },
  { tier: 'platinum', label: 'Platinum', price: 200, lessons: 4, perk: 'Basic + 4 private lessons within the year' },
];

/** Basic is $10 per 2027 term not yet ended (max $40); other tiers are full price. */
export const membershipPrice = (tier: MembershipTier, termEnds: string[], todayIso: string): number => {
  const t = MEMBERSHIP_TIERS.find((x) => x.tier === tier);
  if (!t) return 0;
  if (tier !== 'basic') return t.price;
  let n = termEnds.filter((e) => e >= todayIso).length;
  if (n === 0 && todayIso < '2027-01-01') n = 4;
  return 10 * Math.min(Math.max(n, 1), 4);
};
