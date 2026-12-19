import React, { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MEMBERSHIP_TIERS, type MembershipTier } from '@/utils/membership';

export interface MembershipOption { tier: MembershipTier; price: number; product_id?: string | undefined; product_name?: string | undefined }

interface Props {
  open: boolean;
  studentName: string;
  options?: MembershipOption[] | undefined;
  saving?: boolean | undefined;
  onPick: (tier: MembershipTier) => void;
  onLater: () => void;
}

/** 2027 Annual Membership choice shown before paying (Singapore). */
const MembershipChoiceDialog: React.FC<Props> = ({ open, studentName, options, saving, onPick, onLater }) => {
  const [picked, setPicked] = useState<MembershipTier | null>(null);
  useEffect(() => { if (open) setPicked(null); }, [open]);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onLater(); }}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>2027 Annual Membership</DialogTitle>
          <DialogDescription>
            Annual membership is compulsory from 2027 for {studentName}. Pick one to add it to this payment. Prices include GST; adding membership to term fees does not add extra GST to its price.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {MEMBERSHIP_TIERS.map((t) => {
            const price = options?.find((o) => o.tier === t.tier)?.price ?? t.price;
            const on = picked === t.tier;
            return (
              <button key={t.tier} type="button" onClick={() => setPicked(t.tier)} aria-pressed={on}
                className={`text-left rounded-md border p-3 transition-colors ${on ? 'border-primary bg-primary/10' : 'hover:bg-muted'}`}>
                <div className="flex justify-between font-medium"><span>{t.label}</span><span>S${price.toFixed(2)}</span></div>
                <div className="text-xs text-muted-foreground">
                  {t.tier === 'basic' ? 'Annual membership · S$10 per remaining 2027 term' : t.perk}
                </div>
              </button>
            );
          })}
          <Button disabled={!picked || saving} onClick={() => picked && onPick(picked)}>{saving ? 'Adding…' : 'Add membership'}</Button>
          <Button variant="outline" disabled={saving} onClick={onLater}>Later</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default MembershipChoiceDialog;
