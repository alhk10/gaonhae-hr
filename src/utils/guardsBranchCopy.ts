import { currencyForCountry } from '@/utils/currencyUtils';

export interface CopyBranchOption {
  id: string;
  name: string;
  country: string | null;
  currency: string;
}

export function normalizeCopyBranch(raw: any): CopyBranchOption | null {
  const id = String(raw?.branch_id || raw?.id || '').trim();
  if (!id) return null;
  const name = String(raw?.branch_name || raw?.name || id).trim();
  const country = raw?.country ?? null;
  const currency = raw?.currency ? String(raw.currency).trim().toUpperCase() : currencyForCountry(country);
  return { id, name, country, currency };
}

export function eligibleCopyDestinations(branches: any[], sourceBranchId: string): CopyBranchOption[] {
  const seen = new Set<string>();
  const out: CopyBranchOption[] = [];
  for (const raw of branches || []) {
    const b = normalizeCopyBranch(raw);
    if (!b || b.id === sourceBranchId || seen.has(b.id)) continue;
    seen.add(b.id);
    out.push(b);
  }
  return out;
}

export function priceCurrencyMismatches(
  source: CopyBranchOption | null,
  destinations: CopyBranchOption[],
  selectedIds: string[],
  copyPrices: boolean,
): CopyBranchOption[] {
  if (!copyPrices || !source) return [];
  const picked = new Set(selectedIds);
  return destinations.filter((d) => picked.has(d.id) && d.currency !== source.currency);
}

export function copySettingsSummary(copyAvailability: boolean, copyPrices: boolean): string {
  if (copyAvailability && copyPrices) return 'Availability and prices';
  if (copyAvailability) return 'Availability';
  if (copyPrices) return 'Prices';
  return '';
}

export function canCopyGuardsSettings(state: {
  branchId: string;
  loading: boolean;
  saving: boolean;
  itemCount: number;
  dirtyCount: number;
  eligibleTargetCount: number;
}): { allowed: boolean; reason: string | null } {
  if (state.dirtyCount > 0) return { allowed: false, reason: 'Save your changes before copying.' };
  if (!state.branchId || state.loading || state.saving) return { allowed: false, reason: null };
  if (state.itemCount === 0) return { allowed: false, reason: 'No products to copy.' };
  if (state.eligibleTargetCount === 0) return { allowed: false, reason: 'No other branches available to copy to.' };
  return { allowed: true, reason: null };
}