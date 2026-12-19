import React, { useEffect, useState } from 'react';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MEMBERSHIP_TIERS, type MembershipTier } from '@/utils/membership';

interface Props {
  enabled: boolean;
  sessionId: string | null;
  studentId: string;
  studentName: string;
  /** Called with the new membership invoice id. */
  onAdded: (invoiceId: string) => void;
  /** Reports whether the popup is showing, so other popups can wait. */
  onVisible?: ((open: boolean) => void) | undefined;
}

interface Status { eligible: boolean; invoice_id?: string | undefined; invoice_number?: string | undefined; options?: { tier: MembershipTier; price: number; lessons: number }[] | undefined }

/** 2027 Annual Membership choice, shown once 2027 Term 1 fees are paid (Singapore). */
const MembershipPopup: React.FC<Props> = ({ enabled, sessionId, studentId, studentName, onAdded, onVisible }) => {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [picked, setPicked] = useState<MembershipTier | null>(null);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const { data, refetch } = useQuery({
    queryKey: ['hello-membership', sessionId, studentId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('hello_membership_status', { p_session_id: sessionId, p_student_id: studentId });
      if (error) throw error;
      return data as Status;
    },
    enabled: !!sessionId && !!studentId,
    retry: false,
  });
  const open = enabled && !!data?.eligible && dismissed !== studentId;
  useEffect(() => { onVisible?.(open); }, [open, onVisible]);

  const confirm = async () => {
    if (!picked) return;
    setSaving(true);
    const { data: res, error } = await (supabase as any).rpc('hello_add_membership', { p_session_id: sessionId, p_student_id: studentId, p_tier: picked });
    setSaving(false);
    if (error) { toast.error(error.message || 'Could not add membership'); return; }
    toast.success(`Membership invoice ${res?.invoice_number} created`);
    setDismissed(studentId);
    void refetch();
    void queryClient.invalidateQueries({ queryKey: ['hello-membership-offer'] });
    onAdded(res?.invoice_id);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) setDismissed(studentId); }}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>2027 Annual Membership</DialogTitle>
          <DialogDescription>
            Thank you for paying 2027 Term 1 fees for {studentName}. Annual membership is compulsory from 2027. Please choose one; it will be issued on its own invoice. Prices include GST; adding membership to term fees does not add extra GST to its price.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {MEMBERSHIP_TIERS.map((t) => {
            const price = data?.options?.find((o) => o.tier === t.tier)?.price ?? t.price;
            const on = picked === t.tier;
            return (
              <button key={t.tier} type="button" onClick={() => setPicked(t.tier)}
                className={`text-left rounded-md border p-3 transition-colors ${on ? 'border-primary bg-primary/10' : 'hover:bg-muted'}`}
                aria-pressed={on}>
                <div className="flex justify-between font-medium"><span>{t.label}</span><span>S${price.toFixed(2)}</span></div>
                <div className="text-xs text-muted-foreground">{t.perk}</div>
              </button>
            );
          })}
          <Button disabled={!picked || saving} onClick={confirm}>{saving ? 'Adding…' : 'Add to invoice & pay'}</Button>
          <Button variant="outline" onClick={() => setDismissed(studentId)}>Later</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default MembershipPopup;
