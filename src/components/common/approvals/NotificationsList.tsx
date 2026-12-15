/**
 * Auto-verified payments that need a look and /hello callback requests as notifications.
 * Payments that fully tally are left out by SQL `_auto_payment_tallies` (invoice paid, scan = paid, no duplicate).
 * Same list for superadmin and the all-branch /access password; "Mark as seen" hides an item for both.
 */
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Bell } from 'lucide-react';
import { formatDateTime } from '@/utils/dateFormat';
import { ApprovalLinksProvider, StudentLink, InvoiceLink } from './ApprovalLinks';
import ApprovalMoney, { currencyFor } from './ApprovalMoney';

interface Props { mode: 'access' | 'superadmin' }

const NotificationsList: React.FC<Props> = ({ mode }) => {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const pw = () => (mode === 'access' ? sessionStorage.getItem('access_pw_v1') || '' : null);
  const { data } = useQuery({
    queryKey: ['notifications-list', mode],
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('notifications_list', { p_password: pw() });
      if (error) return null;
      return data as { auto_payments: any[]; callbacks: any[] };
    },
  });
  if (!data) return null;
  const pays = data.auto_payments || [], cbs = data.callbacks || [];
  if (!pays.length && !cbs.length) return null;

  const seen = async (kind: string, id: string) => {
    // Hide the row at once; only this list changes, so nothing else on the page reloads.
    const key = ['notifications-list', mode];
    const prev = qc.getQueryData<any>(key);
    const field = kind === 'callback' ? 'callbacks' : 'auto_payments';
    qc.setQueryData<any>(key, (old: any) => (old ? { ...old, [field]: (old[field] || []).filter((r: any) => String(r.id) !== String(id)) } : old));
    const { error } = await (supabase as any).rpc('notifications_mark_seen', { p_kind: kind, p_ref_id: String(id), p_password: pw() });
    if (error) { qc.setQueryData(key, prev); toast.error(error.message); }
  };
  const seenAll = async () => {
    if (!window.confirm(`Mark all ${pays.length + cbs.length} notifications as seen?`)) return;
    setBusy('all');
    const calls = [];
    if (cbs.length) calls.push((supabase as any).rpc('notifications_mark_seen_many', { p_kind: 'callback', p_ref_ids: cbs.map((r) => String(r.id)), p_password: pw() }));
    if (pays.length) calls.push((supabase as any).rpc('notifications_mark_seen_many', { p_kind: 'auto_payment', p_ref_ids: pays.map((r) => String(r.id)), p_password: pw() }));
    const res = await Promise.all(calls);
    setBusy(null);
    const err = res.find((r: any) => r.error);
    if (err) { toast.error(err.error.message); return; }
    qc.invalidateQueries({ queryKey: ['notifications-list'] });
  };
  const SeenBtn = ({ kind, id }: { kind: string; id: string }) => (
    <Button size="sm" variant="outline" className="h-7 text-xs shrink-0" disabled={busy === id} onClick={() => seen(kind, id)}>Mark as seen</Button>
  );
  const by = (v: string) => (v === 'auto_scan' ? 'screenshot scan' : v === 'guards order' ? 'uniform order' : 'bank email');

  return (
    <ApprovalLinksProvider>
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Bell className="h-4 w-4" /> Notifications <Badge variant="secondary">{pays.length + cbs.length}</Badge>
            <Button size="sm" variant="ghost" className="ml-auto h-7 text-xs" disabled={busy === 'all'} onClick={seenAll}>Mark all as seen</Button>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 max-h-[480px] overflow-y-auto">
          {cbs.map((r) => (
            <div key={`c${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">Callback request</Badge>
                  {r.student_id ? <StudentLink name={r.name} studentId={r.student_id} className="font-medium" /> : <span className="font-medium">{r.name}</span>}
                  {r.branch_name && <span className="text-xs text-muted-foreground">{r.branch_name}</span>}
                </div>
                <p className="text-[11px] break-words"><span className="text-muted-foreground">Request </span>Call back{r.type ? ` about ${String(r.type).replace(/_/g, ' ')}` : ''}{r.preferred_time ? ` (${r.preferred_time})` : ''}{r.message ? ` — ${r.message}` : ''}</p>
                <p className="text-[11px] text-muted-foreground">
                  {r.phone && <a className="underline" href={`tel:${r.phone}`}>{r.phone}</a>}{r.email ? ` · ${r.email}` : ''} · {r.status} · {formatDateTime(r.created_at)}
                </p>
              </div>
              <SeenBtn kind="callback" id={r.id} />
            </div>
          ))}
          {pays.map((r) => (
            <div key={`p${r.id}`} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">Auto-verified payment</Badge>
                  <StudentLink name={r.student_name || 'Student'} studentId={r.student_id} className="font-medium" />
                  {r.invoice_id && <InvoiceLink invoiceId={r.invoice_id} invoiceNumber={r.invoice_number} className="text-xs" />}
                  {r.branch_name && <span className="text-xs text-muted-foreground">{r.branch_name}</span>}
                </div>
                <p className="text-[11px]"><span className="text-muted-foreground">Done </span>{r.payment_number || 'Payment'}{r.method ? ` (${r.method})` : ''} verified automatically by {by(r.verified_by || '')}</p>
                <ApprovalMoney currency={currencyFor(r.country)} invoiceTotal={r.invoice_total} paid={r.amount} scanned={r.scanned ?? undefined} />
                <p className="text-[11px] text-muted-foreground">{formatDateTime(r.verified_at)}</p>
              </div>
              <SeenBtn kind="auto_payment" id={r.id} />
            </div>
          ))}
        </CardContent>
      </Card>
    </ApprovalLinksProvider>
  );
};

export default NotificationsList;
