/**
 * One "Approval Requests" area shared by the Superadmin dashboard and /access Summary.
 * Each <ApprovalSection> holds one existing list. A list with nothing waiting renders
 * nothing, so its section collapses; filter buttons appear only for groups that have
 * something waiting, and student names / invoice numbers inside open the shared windows.
 */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApprovalLinksProvider } from './ApprovalLinks';

export const APPROVAL_GROUPS = [
  ['students', 'Students'],
  ['staff', 'Staff'],
  ['invoices', 'Invoices'],
  ['payments', 'Payments'],
  ['submissions', 'Submissions'],
  ['messages', 'Messages'],
  ['notifications', 'Notifications'],
  ['inventory', 'Inventory'],
] as const;
export type ApprovalGroup = (typeof APPROVAL_GROUPS)[number][0];
type Filter = ApprovalGroup | 'all';

const FilterCtx = createContext<Filter>('all');

/** One list inside Approval Requests; stays mounted while filtered out so nothing reloads. */
export const ApprovalSection: React.FC<{ group: ApprovalGroup; children: React.ReactNode }> = ({ group, children }) => {
  const filter = useContext(FilterCtx);
  return (
    <div data-approval-group={group} hidden={filter !== 'all' && filter !== group} className="space-y-3 empty:hidden">
      {children}
    </div>
  );
};

interface Props {
  /** Requests waiting for a decision; omit to show no number. */
  count?: number | undefined;
  children: React.ReactNode;
}

const ApprovalRequests: React.FC<Props> = ({ count, children }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [present, setPresent] = useState<ApprovalGroup[]>([]);

  // Lists decide for themselves whether they have anything to show, so read which sections are filled.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const filled = new Set<string>();
      el.querySelectorAll<HTMLElement>(':scope > [data-approval-group]').forEach((n) => {
        if (n.childElementCount > 0 && n.dataset["approvalGroup"]) filled.add(n.dataset["approvalGroup"]);
      });
      const next = APPROVAL_GROUPS.map(([key]) => key).filter((key) => filled.has(key));
      setPresent((prev) => (prev.join() === next.join() ? prev : next));
    };
    read();
    const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(read); });
    observer.observe(el, { childList: true, subtree: true });
    return () => { observer.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    if (filter !== 'all' && !present.includes(filter)) setFilter('all');
  }, [present, filter]);

  return (
    <section aria-label="Approval Requests" data-testid="approval-requests" className="space-y-3 sm:rounded-lg sm:border sm:p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ClipboardCheck className="h-4 w-4" /> Approval Requests
        </h2>
        {!!count && count > 0 && <Badge variant="destructive" className="text-[10px]">{count}</Badge>}
      </div>
      {present.length > 1 && (
        <div role="group" aria-label="Filter approval requests" className="flex flex-wrap gap-1.5">
          <Button size="sm" variant={filter === 'all' ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => setFilter('all')}>All</Button>
          {APPROVAL_GROUPS.filter(([key]) => present.includes(key)).map(([key, label]) => (
            <Button key={key} size="sm" variant={filter === key ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => setFilter(key)}>
              {label}
            </Button>
          ))}
        </div>
      )}
      {present.length === 0 && <p className="text-sm text-muted-foreground">Nothing is waiting for approval.</p>}
      <FilterCtx.Provider value={filter}>
        <ApprovalLinksProvider>
          <div ref={listRef} className="flex flex-col gap-3">{children}</div>
        </ApprovalLinksProvider>
      </FilterCtx.Provider>
    </section>
  );
};

export default ApprovalRequests;
