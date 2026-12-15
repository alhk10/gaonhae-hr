import {
  getComponentsForCart,
  invoiceVariantLines,
  type GuardsCartItem,
  type VariantSelectionsMap,
} from '@/services/guardsPurchaseService';

export interface GuardsOrderDisplayLine {
  key: string;
  name: string;
  quantity: number;
  size: string | null;
  color: string | null;
  gender: string | null;
  missing: Array<'Size' | 'Colour' | 'Gender'>;
}

const text = (value: unknown): string | null => {
  const result = String(value ?? '').trim();
  return result || null;
};

const quantityOf = (item: any): number => Number(item?.qty || 1);

/** Limited-edition labels repeat the chosen design and size in parentheses. */
const productName = (item: any): string => {
  let name = text(item?.label) || text(item?.name) || text(item?.product_name) || 'Item';
  if (String(item?.key || '').startsWith('le:')) {
    name = name.replace(/^Limited Edition\s*-\s*/i, '');
    if (item?.design || item?.size) name = name.replace(/\s*\([^)]*\)\s*$/, '');
  }
  return name;
};

/**
 * Product lines for staff order summaries. Package components are expanded so
 * their own size, colour and gender selections remain visible.
 */
export const guardsOrderDisplayLines = (
  items: GuardsCartItem[] | any[],
  gender: string | null,
  selections: VariantSelectionsMap | null,
): GuardsOrderDisplayLine[] => {
  const selected = selections || {};
  const output: GuardsOrderDisplayLine[] = [];

  (items || []).forEach((item: any, itemIndex: number) => {
    const invoiceLine = invoiceVariantLines([item])[0];
    if (invoiceLine) {
      output.push({
        key: `inv:${invoiceLine.itemId}`,
        name: invoiceLine.name,
        quantity: invoiceLine.qty,
        size: invoiceLine.size,
        color: invoiceLine.design,
        gender: null,
        missing: invoiceLine.size ? [] : ['Size'],
      });
      return;
    }

    const components = getComponentsForCart([item], gender);
    if (!components.length) {
      output.push({
        key: String(item?.key || `item:${itemIndex}`),
        name: productName(item),
        quantity: quantityOf(item),
        size: text(item?.size),
        color: text(item?.design) || text(item?.color),
        gender: null,
        missing: [],
      });
      return;
    }

    components.forEach((component) => {
      const choice = selected[component.product_id] || {};
      const size = text(choice.size) || text(item?.product_id === component.product_id ? item?.size : null);
      const color = text(choice.color) || text(item?.product_id === component.product_id ? item?.design : null);
      const chosenGender = text(choice.gender);
      const missing: GuardsOrderDisplayLine['missing'] = [];
      if (!size) missing.push('Size');
      if (component.colors.length > 0 && !color) missing.push('Colour');
      if (component.genderChoice && !chosenGender) missing.push('Gender');
      output.push({
        key: `${String(item?.key || itemIndex)}:${component.product_id}`,
        name: component.name,
        quantity: quantityOf(item),
        size,
        color,
        gender: chosenGender,
        missing,
      });
    });
  });

  return output;
};
