import React, { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import SignaturePad from '@/components/common/SignaturePad';
import { toast } from 'sonner';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2 } from 'lucide-react';
import { collectionItems, collectionSelectionValid } from '@/utils/guardsCollectionItems';
import { formatDate } from '@/utils/dateFormat';
import InvoiceDetailDialog from './InvoiceDetailDialog';
import type { GuardsPurchaseRow } from '@/services/guardsPurchaseService';

interface Props {
  row: GuardsPurchaseRow | null;
  onOpenChange: (open: boolean) => void;
  onSave: (collectedAtIso: string, signature: string | null, itemKeys: string[]) => Promise<void>;
}

/** Record collection of an order: date collected plus an optional signature. */
const GuardsCollectDialog: React.FC<Props> = ({ row, onOpenChange, onSave }) => {
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [signature, setSignature] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [keys, setKeys] = useState<string[]>([]);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const busy = useRef(false);
  const lines = row ? collectionItems(row) : [];
  useEffect(() => { if (row) { setDate(new Date()); setSignature(null); setKeys(collectionItems(row).filter(l => !l.collected).map(l => l.key)); } }, [row]);

  const save = async () => {
    if (busy.current || !row) return;
    if (!collectionSelectionValid(row, keys)) { toast.error('Select at least one item to collect'); return; }
    if (!date) { toast.error('Pick the date collected'); return; }
    const d = new Date(date);
    const now = new Date();
    d.setHours(now.getHours(), now.getMinutes(), 0, 0);
    busy.current = true;
    setSaving(true);
    try { await onSave(d.toISOString(), signature, keys); toast.success('Collection saved'); }
    catch (e: any) { toast.error(e?.message || 'Failed to save'); }
    finally { busy.current = false; setSaving(false); }
  };

  return (
    <>
    <Dialog open={!!row} onOpenChange={open => { if (!busy.current) onOpenChange(open); }}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Collect order{row ? ` — ${row.first_name} ${row.last_name}` : ''}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {row?.invoice_id ? <button type="button" className="text-primary font-mono underline" onClick={() => setInvoiceOpen(true)}>{row.invoice_number || 'View invoice'}</button> : <span>{row?.reference_number}</span>}
            <span>{row?.branch_name}</span><span>${Number(row?.total || 0).toFixed(2)}</span>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">Items handed over</Label>
            {lines.map(line => <label key={line.key} className="flex gap-2 rounded border p-2 cursor-pointer">
              <Checkbox aria-label={line.name} checked={line.collected || keys.includes(line.key)} disabled={saving || line.collected} onCheckedChange={checked => setKeys(prev => checked ? [...prev, line.key] : prev.filter(k => k !== line.key))} />
              <span className="min-w-0"><span className="font-medium">{line.name}</span><span className="block text-muted-foreground">{[line.size, line.color, line.gender, `Qty ${line.quantity}`].filter(Boolean).join(' · ')}</span>
              {line.collected && <span className="block text-muted-foreground">Collected {formatDate(line.collectedAt)}</span>}</span>
            </label>)}
            <p className="text-muted-foreground">Untick items not handed over. They will stay uncollected.</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Date collected</Label>
            <DatePicker selected={date} onSelect={setDate} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Signature (optional)</Label>
            <SignaturePad value={signature} onChange={setSignature} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={saving || !row || !collectionSelectionValid(row, keys)}>{saving ? <><Loader2 className="mr-1 h-3 w-3 animate-spin" />Saving…</> : signature ? 'Save' : 'Save without signature'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <InvoiceDetailDialog invoiceId={row?.invoice_id || null} invoiceNumber={row?.invoice_number || null} open={invoiceOpen && !!row} onOpenChange={setInvoiceOpen} />
    </>
  );
};

export default GuardsCollectDialog;
