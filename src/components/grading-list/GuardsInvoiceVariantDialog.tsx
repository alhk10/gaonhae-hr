import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { invoiceVariantLines, setGuardsInvoiceVariant, type GuardsPurchaseRow } from '@/services/guardsPurchaseService';

interface Props {
  row: GuardsPurchaseRow | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

/** Set the size and colour saved on each invoice line behind an order; amounts stay the same. */
const GuardsInvoiceVariantDialog: React.FC<Props> = ({ row, onOpenChange, onSaved }) => {
  const lines = row ? invoiceVariantLines((row.items || []) as any[]) : [];
  const [values, setValues] = useState<Record<string, { size: string; color: string }>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!row) return;
    const v: Record<string, { size: string; color: string }> = {};
    invoiceVariantLines((row.items || []) as any[]).forEach(l => { v[l.itemId] = { size: l.size || '', color: l.design || '' }; });
    setValues(v);
  }, [row]);

  const save = async () => {
    if (!row) return;
    if (lines.some(l => !values[l.itemId]?.size)) { toast.error('Pick a size for every item'); return; }
    setSaving(true);
    try {
      for (const l of lines) {
        const v = values[l.itemId];
        if (v.size !== (l.size || '') || v.color !== (l.design || '')) {
          await setGuardsInvoiceVariant(row.id, l.itemId, v.size, v.color || null);
        }
      }
      toast.success('Variants saved to the invoice');
      onSaved();
    } catch (e: any) { toast.error(e?.message || 'Failed to save variants'); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={!!row} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="text-base">Item variants{row?.invoice_number ? ` — ${row.invoice_number}` : ''}</DialogTitle></DialogHeader>
        <div className="space-y-3 text-xs">
          {lines.map(l => (
            <div key={l.itemId} className="space-y-1 border rounded p-2">
              <div className="font-medium">{l.qty}× {l.name}</div>
              <div className="flex gap-2">
                <div className="flex-1 space-y-0.5">
                  <Label className="text-[10px]">Size</Label>
                  <Select value={values[l.itemId]?.size || ''} onValueChange={(s) => setValues(p => ({ ...p, [l.itemId]: { ...p[l.itemId], size: s } }))}>
                    <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Size" /></SelectTrigger>
                    <SelectContent>
                      {Array.from(new Set([...(l.size ? [l.size] : []), ...l.sizes])).map(s => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex-1 space-y-0.5">
                  <Label className="text-[10px]">Colour (optional)</Label>
                  <Input className="h-7 text-xs" value={values[l.itemId]?.color || ''}
                    onChange={(e) => setValues(p => ({ ...p, [l.itemId]: { ...p[l.itemId], color: e.target.value } }))} />
                </div>
              </div>
            </div>
          ))}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={saving}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default GuardsInvoiceVariantDialog;
