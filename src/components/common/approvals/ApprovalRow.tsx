/** Standard approval/verification row: type badge + who/what, one Request line, optional money line, meta, Approve/Reject. */
import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Props {
  type: string;
  title: React.ReactNode;
  request: React.ReactNode;
  money?: React.ReactNode | undefined;
  meta?: React.ReactNode | undefined;
  onApprove?: (() => void) | undefined;
  onReject?: (() => void) | undefined;
  busy?: boolean | undefined;
  extraActions?: React.ReactNode | undefined;
}

const ApprovalRow: React.FC<Props> = ({ type, title, request, money, meta, onApprove, onReject, busy, extraActions }) => (
  <div className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
    <div className="min-w-0 space-y-0.5">
      <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">{type}</Badge>{title}</div>
      <p className="text-[11px] break-words"><span className="text-muted-foreground">Request </span>{request}</p>
      {money}
      {meta && <p className="text-[11px] text-muted-foreground">{meta}</p>}
    </div>
    <div className="flex gap-1 shrink-0">
      {extraActions}
      {onApprove && <Button size="sm" className="h-7 text-xs" disabled={busy} onClick={onApprove}>Approve</Button>}
      {onReject && <Button size="sm" variant="outline" className="h-7 text-xs text-destructive" disabled={busy} onClick={onReject}>Reject</Button>}
    </div>
  </div>
);

export default ApprovalRow;
