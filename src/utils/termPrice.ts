/**
 * Scheduled "new price from term" lookup. Mirrors SQL `_product_term_price`:
 * the latest change whose start term is on/before the invoice term wins,
 * a branch-specific change beats an all-branch one.
 */
export interface TermPriceRow { product_id: string; branch_id: string | null; from_year: number; from_term: number; price: number }

export const termKey = (year: number | null | undefined, termNumber: number | null | undefined, name?: string | null): number | null => {
  if (!year) return null;
  const n = termNumber ?? (Number((name || '').match(/term\s*(\d)/i)?.[1]) || 0);
  return year * 10 + n;
};

export const resolveTermPrice = (
  rows: TermPriceRow[], productId: string, branchId: string | null | undefined, key: number | null,
): number | null => {
  if (key == null) return null;
  const hits = rows
    .filter(r => r.product_id === productId && (r.branch_id == null || r.branch_id === branchId) && r.from_year * 10 + r.from_term <= key)
    .sort((a, b) => (a.branch_id == null ? 1 : 0) - (b.branch_id == null ? 1 : 0) || (b.from_year * 10 + b.from_term) - (a.from_year * 10 + a.from_term));
  return hits.length ? Number(hits[0]!.price) : null;
};

export const termLabel = (year: number, term: number) => `${year} Term ${term}`;
