import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

interface Props {
  open: boolean;
  invoiceNumber?: string | null | undefined;
  paid: number;
  busy?: boolean | undefined;
  onCancel: () => void;
  onConfirm: (refund: boolean) => void;
}

/** Asks whether a deleted invoice's payments go back to the student as credit. */
const DeletionRefundDialog: React.FC<Props> = ({ open, invoiceNumber, paid, busy, onCancel, onConfirm }) => {
  const [choice, setChoice] = React.useState<'credit' | 'none'>('credit');
  React.useEffect(() => { if (open) setChoice('credit'); }, [open]);
  const amt = `$${paid.toFixed(2)}`;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-w-[95vw] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base break-words">Delete {invoiceNumber || 'invoice'} · Paid {amt}</DialogTitle>
        </DialogHeader>
        <RadioGroup value={choice} onValueChange={(v) => setChoice(v as 'credit' | 'none')} className="space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <RadioGroupItem value="credit" id="refund-credit" />
            <Label htmlFor="refund-credit">Refund {amt} to the student as credit</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="none" id="refund-none" />
            <Label htmlFor="refund-none">Delete without refund</Label>
          </div>
        </RadioGroup>
        <p className="text-xs text-muted-foreground">Linked grading, competition and uniform orders are cancelled either way.</p>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant="destructive" onClick={() => onConfirm(choice === 'credit')} disabled={busy}>Approve deletion</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DeletionRefundDialog;
