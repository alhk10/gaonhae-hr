import React, { useState } from 'react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/utils/dateFormat';
import { markMembershipLesson, type StudentMembership } from '@/services/membershipService';

const label = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Tier colours: Basic slate, Silver grey, Gold amber, Platinum dark indigo. */
export const TIER_CLASSES: Record<string, string> = {
  basic: 'border-slate-400 bg-slate-100 text-slate-700',
  silver: 'border-gray-300 bg-gradient-to-r from-gray-100 to-gray-300 text-gray-800',
  gold: 'border-amber-500 bg-amber-100 text-amber-800',
  platinum: 'border-indigo-950 bg-indigo-950 text-white',
};
export const tierClass = (t?: string | null) => TIER_CLASSES[(t || '').toLowerCase()] || 'border-muted bg-muted text-foreground';

/** Membership tier (current year) with private lessons left and expiry; staff mark lessons used. */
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
  if (m.private_lessons_total === 0) return <span title={`${m.membership_year || 2027} ${label(m.tier)} membership`} className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${tierClass(m.tier)}`}>{text}</span>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${tierClass(m.tier)}`}>{text}</button>
      </PopoverTrigger>
      <PopoverContent className="w-64 text-xs space-y-2">
        <div className="font-medium">{m.membership_year || 2027} {label(m.tier)} Membership</div>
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
