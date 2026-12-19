import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import {
  approvalRefundChoice,
  invoiceRefundChoiceIsOverride,
  invoiceRefundChoiceLabel,
  normalizeInvoiceRefundChoice,
  type InvoiceRefundChoice,
} from '@/utils/invoiceRefundChoice';

interface Props {
  open: boolean;
  invoiceNumber?: string | null | undefined;
  paid: number;
  busy?: boolean | undefined;
  requestedChoice?: string | null | undefined;
  operation?: 'deletion' | 'cancellation' | undefined;
  onCancel: () => void;
  onConfirm: (refund: boolean) => void;
}

/** Confirms the final refund outcome, preserving and allowing an override of the staff request. */
const DeletionRefundDialog: React.FC<Props> = ({
  open, invoiceNumber, paid, busy, requestedChoice, operation = 'deletion', onCancel, onConfirm,
}) => {
  const [choice, setChoice] = React.useState<InvoiceRefundChoice>('credit');
  const requested = normalizeInvoiceRefundChoice(requestedChoice);
  React.useEffect(() => { if (open) setChoice(approvalRefundChoice(requestedChoice)); }, [open, requestedChoice]);
  const amt = `$${paid.toFixed(2)}`;
  const overridden = invoiceRefundChoiceIsOverride(requested, choice);
  const action = operation === 'cancellation' ? 'cancellation' : 'deletion';
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-w-[95vw] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base break-words">Approve {action} · {invoiceNumber || 'invoice'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-1 text-xs">
          <p><span className="text-muted-foreground">Paid </span><span className="font-medium">{amt}</span></p>
          <p><span className="text-muted-foreground">Staff choice </span><span className="font-medium">{invoiceRefundChoiceLabel(requested)}</span></p>
        </div>
        <RadioGroup value={choice} onValueChange={(v) => setChoice(v as InvoiceRefundChoice)} className="space-y-2 text-sm">
          <div className="flex min-h-8 items-center gap-2">
            <RadioGroupItem value="credit" id="refund-credit" />
            <Label htmlFor="refund-credit">Refund {amt} as student credits</Label>
          </div>
          <div className="flex min-h-8 items-center gap-2">
            <RadioGroupItem value="none" id="refund-none" />
            <Label htmlFor="refund-none">Cancel &amp; no refund</Label>
          </div>
        </RadioGroup>
        {overridden && (
          <p className="text-xs font-medium text-destructive" role="status">
            This overrides the staff choice: {invoiceRefundChoiceLabel(requested)}.
          </p>
        )}
        <p className="text-xs text-muted-foreground">{operation === 'cancellation'
          ? 'Class entitlements are deactivated and unmarked bookings are removed either way.'
          : 'Linked grading, competition and uniform orders are cancelled either way.'}</p>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onCancel} disabled={busy}>Back</Button>
          <Button variant="destructive" onClick={() => onConfirm(choice === 'credit')} disabled={busy}>Approve {action}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DeletionRefundDialog;
