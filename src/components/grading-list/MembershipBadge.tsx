import React, { useState } from 'react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/utils/dateFormat';
import { markMembershipLesson, type StudentMembership } from '@/services/membershipService';

const label = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** 2027 membership tier with private lessons left and expiry; staff mark lessons used. */
const MembershipBadge: React.FC<{ m: StudentMembership; canEdit: boolean; onChanged: () => void }> = ({ m, canEdit, onChanged }) => {
  const [busy, setBusy] = useState(false);
  const left = m.private_lessons_total - m.private_lessons_used;
  const change = async (d: 1 | -1) => {
    setBusy(true);
    try { await markMembershipLesson(m.id, d); onChanged(); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  const text = m.private_lessons_total > 0 ? `${label(m.tier)} · ${left}/${m.private_lessons_total} PL` : `${label(m.tier)} member`;
  if (m.private_lessons_total === 0) return <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium">{text}</span>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="rounded-full border border-primary/40 bg-primary/5 px-2 py-0.5 text-[10px] font-medium text-primary">{text}</button>
      </PopoverTrigger>
      <PopoverContent className="w-64 text-xs space-y-2">
        <div className="font-medium">2027 {label(m.tier)} Membership</div>
        <div>Private lessons left: {left} of {m.private_lessons_total}</div>
        {m.valid_to && <div>Use by: {formatDate(m.valid_to)}</div>}
        {canEdit && (
          <div className="flex gap-2">
            <Button size="sm" className="h-7 text-xs" disabled={busy || left <= 0} onClick={() => change(1)}>Use 1 lesson</Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy || m.private_lessons_used <= 0} onClick={() => change(-1)}>Undo</Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};

export default MembershipBadge;
