import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import {
  getComponentsForCart,
  invoiceVariantLines,
  setGuardsInvoiceVariant,
  setGuardsVariantSelections,
  type GuardsPurchaseRow,
  type PurchaseComponentSpec,
  type VariantSelectionsMap,
} from '@/services/guardsPurchaseService';

interface Props {
  row: GuardsPurchaseRow | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (updatedRow: GuardsPurchaseRow) => void;
  saveLabel?: string | undefined;
}

type VariantValue = { size: string; color: string; gender: 'male' | 'female' | '' };
type ComponentLine = PurchaseComponentSpec & { qty: number };

/** Set every required size, colour and gender before an order is collected. */
const GuardsInvoiceVariantDialog: React.FC<Props> = ({ row, onOpenChange, onSaved, saveLabel = 'Save' }) => {
  const invoiceLines = row ? invoiceVariantLines((row.items || []) as any[]) : [];
  const componentLines: ComponentLine[] = row && invoiceLines.length === 0
    ? ((row.items || []) as any[]).flatMap((item) =>
        getComponentsForCart([item], row.gender).map((component) => ({
          ...component,
          qty: Number(item.qty || 1),
        })),
      )
    : [];
  const [values, setValues] = useState<Record<string, VariantValue>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!row) return;
    const next: Record<string, VariantValue> = {};
    invoiceVariantLines((row.items || []) as any[]).forEach((line) => {
      next[line.itemId] = { size: line.size || '', color: line.design || '', gender: '' };
    });
    if (invoiceVariantLines((row.items || []) as any[]).length === 0) {
      ((row.items || []) as any[]).forEach((item) => {
        getComponentsForCart([item], row.gender).forEach((component) => {
          const saved = row.variant_selections?.[component.product_id];
          next[component.product_id] = {
            size: saved?.size || '',
            color: saved?.color || '',
            gender: saved?.gender || '',
          };
        });
      });
    }
    setValues(next);
  }, [row]);

  const updateValue = (key: string, patch: Partial<VariantValue>) => {
    setValues((previous) => ({
      ...previous,
      [key]: { size: '', color: '', gender: '', ...previous[key], ...patch },
    }));
  };

  const save = async () => {
    if (!row) return;
    if (invoiceLines.some((line) => !values[line.itemId]?.size)) {
      toast.error('Pick a size for every item');
      return;
    }
    if (componentLines.some((component) => {
      const value = values[component.product_id];
      return !value?.size
        || (component.colors.length > 0 && !value.color)
        || (component.genderChoice && !value.gender);
    })) {
      toast.error('Select every required size, colour and gender');
      return;
    }

    setSaving(true);
    try {
      let updatedRow = row;
      if (invoiceLines.length > 0) {
        for (const line of invoiceLines) {
          const value = values[line.itemId];
          if (value!.size !== (line.size || '') || value!.color !== (line.design || '')) {
            await setGuardsInvoiceVariant(row.id, line.itemId, value!.size, value!.color || null);
          }
        }
        const items = ((row.items || []) as any[]).map((item) => {
          if (!String(item?.key || '').startsWith('inv:')) return item;
          const value = values[String(item.key).slice(4)];
          return value ? { ...item, size: value.size, design: value.color || null } : item;
        });
        updatedRow = { ...row, items };
      }

      if (componentLines.length > 0) {
        const selections: VariantSelectionsMap = { ...(row.variant_selections || {}) };
        componentLines.forEach((component) => {
          const value = values[component.product_id];
          selections[component.product_id] = {
            ...selections[component.product_id],
            size: value!.size,
            color: component.colors.length > 0 ? value!.color : selections[component.product_id]?.color,
            gender: component.genderChoice ? value!.gender || undefined : selections[component.product_id]?.gender,
          };
        });
        await setGuardsVariantSelections(row.id, selections);
        updatedRow = { ...updatedRow, variant_selections: selections };
      }

      toast.success(invoiceLines.length > 0 ? 'Variants saved to the invoice' : 'Variants saved');
      onSaved(updatedRow);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to save variants');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!row} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {invoiceLines.length > 0 ? 'Item variants' : 'Select variants'}
            {row?.invoice_number ? ` — ${row.invoice_number}` : row ? ` — ${row.first_name} ${row.last_name}` : ''}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          {invoiceLines.map((line) => (
            <div key={line.itemId} className="space-y-1 border rounded p-2">
              <div className="font-medium">{line.qty}× {line.name}</div>
              <div className="flex gap-2">
                <div className="flex-1 space-y-0.5">
                  <Label className="text-[10px]" htmlFor={`invoice-size-${line.itemId}`}>Size</Label>
                  <Select value={values[line.itemId]?.size || ''} onValueChange={(size) => updateValue(line.itemId, { size })}>
                    <SelectTrigger id={`invoice-size-${line.itemId}`} className="h-7 text-xs"><SelectValue placeholder="Size" /></SelectTrigger>
                    <SelectContent>
                      {Array.from(new Set([...(line.size ? [line.size] : []), ...line.sizes])).map((size) => (
                        <SelectItem key={size} value={size} className="text-xs">{size}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex-1 space-y-0.5">
                  <Label className="text-[10px]" htmlFor={`invoice-color-${line.itemId}`}>Colour (optional)</Label>
                  <Input
                    id={`invoice-color-${line.itemId}`}
                    className="h-7 text-xs"
                    value={values[line.itemId]?.color || ''}
                    onChange={(event) => updateValue(line.itemId, { color: event.target.value })}
                  />
                </div>
              </div>
            </div>
          ))}

          {componentLines.map((component, index) => {
            const value = values[component.product_id] || { size: '', color: '', gender: '' };
            return (
              <div key={`${component.product_id}-${index}`} className="space-y-2 border rounded p-2">
                <div className="font-medium">{component.qty}× {component.name}</div>
                <div className="grid grid-cols-2 gap-2">
                  {component.genderChoice && (
                    <div className="space-y-0.5">
                      <Label className="text-[10px]" htmlFor={`component-${index}-gender`}>Gender</Label>
                      <Select value={value.gender} onValueChange={(gender) => updateValue(component.product_id, { gender: gender as 'male' | 'female' })}>
                        <SelectTrigger id={`component-${index}-gender`} className="h-7 text-xs"><SelectValue placeholder="Gender" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="male" className="text-xs">Male</SelectItem>
                          <SelectItem value="female" className="text-xs">Female</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-0.5">
                    <Label className="text-[10px]" htmlFor={`component-${index}-size`}>Size</Label>
                    <Select value={value.size} onValueChange={(size) => updateValue(component.product_id, { size })}>
                      <SelectTrigger id={`component-${index}-size`} className="h-7 text-xs"><SelectValue placeholder="Size" /></SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set([...(value.size ? [value.size] : []), ...component.sizes])).map((size) => (
                          <SelectItem key={size} value={size} className="text-xs">{size}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {component.colors.length > 0 && (
                    <div className="space-y-0.5">
                      <Label className="text-[10px]" htmlFor={`component-${index}-color`}>Colour</Label>
                      <Select value={value.color} onValueChange={(color) => updateValue(component.product_id, { color })}>
                        <SelectTrigger id={`component-${index}-color`} className="h-7 text-xs"><SelectValue placeholder="Colour" /></SelectTrigger>
                        <SelectContent>
                          {component.colors.map((color) => (
                            <SelectItem key={color} value={color} className="text-xs">{color}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={saving}>{saveLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default GuardsInvoiceVariantDialog;
