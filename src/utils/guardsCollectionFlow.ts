import {
  isVariantSelectionComplete,
  type GuardsCartItem,
  type VariantSelectionsMap,
} from '@/services/guardsPurchaseService';

export type GuardsCollectionStartStep = 'blocked' | 'variants' | 'collect';

/** Decide what happens when staff start collecting an order. */
export const guardsCollectionStartStep = ({
  saleStatus,
  items,
  gender,
  selections,
}: {
  saleStatus: string | null | undefined;
  items: GuardsCartItem[] | any[];
  gender: string | null;
  selections: VariantSelectionsMap | null;
}): GuardsCollectionStartStep => {
  if ((saleStatus || '').toLowerCase() !== 'verified') return 'blocked';
  return isVariantSelectionComplete(items, gender, selections) ? 'collect' : 'variants';
};
