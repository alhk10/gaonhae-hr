import type { GuardsPurchaseRow } from '@/services/guardsPurchaseService';
import { guardsOrderDisplayLines } from './guardsOrderDisplay';
export type CollectedItems = Record<string, { at: string; by: string | null }>;
export function collectionItems(row: GuardsPurchaseRow) {
  return guardsOrderDisplayLines(row.items || [], row.gender, row.variant_selections).map(line => ({
    ...line, collected: row.collected || !!row.collected_items?.[line.key],
    collectedAt: row.collected_items?.[line.key]?.at || (row.collected ? row.collected_at : null),
  }));
}
export function collectionProgress(row: GuardsPurchaseRow) {
  const lines = collectionItems(row);
  return { total: lines.length, collected: lines.filter(l => l.collected).length };
}
export function collectionSelectionValid(row: GuardsPurchaseRow, keys: string[]) {
  return collectionItems(row).some(l => !l.collected && keys.includes(l.key));
}
