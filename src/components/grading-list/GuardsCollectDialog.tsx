import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import SignaturePad from '@/components/common/SignaturePad';
import { toast } from 'sonner';
import type { GuardsPurchaseRow } from '@/services/guardsPurchaseService';

interface Props {
  row: GuardsPurchaseRow | null;
  onOpenChange: (open: boolean) => void;
  onSave: (collectedAtIso: string, signature: string | null) => Promise<void>;
}

/** Record collection of an order: date collected plus an optional signature. */
const GuardsCollectDialog: React.FC<Props> = ({ row, onOpenChange, onSave }) => {
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [signature, setSignature] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (row) { setDate(new Date()); setSignature(null); } }, [row]);

  const save = async () => {
    if (!date) { toast.error('Pick the date collected'); return; }
    const d = new Date(date);
    const now = new Date();
    d.setHours(now.getHours(), now.getMinutes(), 0, 0);
    setSaving(true);
    try { await onSave(d.toISOString(), signature); toast.success('Marked as collected'); }
    catch (e: any) { toast.error(e?.message || 'Failed to save'); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={!!row} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Collect order{row ? ` — ${row.first_name} ${row.last_name}` : ''}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-xs">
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
          <Button size="sm" onClick={save} disabled={saving}>{signature ? 'Save' : 'Save without signature'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default GuardsCollectDialog;
