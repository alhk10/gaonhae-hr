import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/utils/dateFormat';
import { toast } from 'sonner';
import StudentProfileDialog from '@/components/grading-list/StudentProfileDialog';
import InvoiceDetailDialog from '@/components/grading-list/InvoiceDetailDialog';

interface Props { mode: 'access' | 'superadmin' }

/** Grading fee overrides log. Access mode only renders for the all-branch password (RPC refuses others). */
const GradingOverridesList: React.FC<Props> = ({ mode }) => {
  const qc = useQueryClient();
  const [profileId, setProfileId] = React.useState<string | null>(null);
  const [invoiceView, setInvoiceView] = React.useState<{ id: string; number: string } | null>(null);
  const pw = () => sessionStorage.getItem('access_pw_v1') || '';
  const { data: allRows, isError } = useQuery({
    queryKey: ['grading-overrides', mode],
    retry: false,
    queryFn: async () => {
      if (mode === 'access') {
        const { data, error } = await (supabase as any).rpc('access_grading_overrides', { p_password: pw() });
        if (error) throw error;
        return (data || []) as any[];
      }
      const { data, error } = await (supabase as any).from('grading_override_log')
        .select('*')
        .order('created_at', { ascending: false }).limit(300);
      if (error) throw error;
      const list = (data || []) as any[];
      const ids = (k: string) => [...new Set(list.map((r) => r[k]).filter(Boolean))];
      const [st, br, tm] = await Promise.all([
        ids('student_id').length ? supabase.from('students').select('id,first_name,last_name').in('id', ids('student_id')) : Promise.resolve({ data: [] }),
        ids('branch_id').length ? supabase.from('branches').select('id,name').in('id', ids('branch_id')) : Promise.resolve({ data: [] }),
        ids('term_id').length ? (supabase as any).from('term_calendars').select('id,name').in('id', ids('term_id')) : Promise.resolve({ data: [] }),
      ]);
      const m = (d: any) => new Map(((d?.data || []) as any[]).map((x) => [String(x.id), x]));
      const sm = m(st), bm = m(br), tmm = m(tm);
      const regIds = ids('registration_id');
      const invMap = new Map<string, any>();
      if (regIds.length) {
        const { data: regs } = await (supabase as any).from('grading_registrations').select('id, invoice_items(invoice_id, invoices(id, invoice_number))').in('id', regIds);
        for (const g of (regs || []) as any[]) { const inv = g.invoice_items?.invoices; if (inv) invMap.set(String(g.id), inv); }
      }
      return list.map((r) => {
        const s: any = sm.get(String(r.student_id));
        return {
          ...r,
          invoice_id: invMap.get(String(r.registration_id))?.id, invoice_number: invMap.get(String(r.registration_id))?.invoice_number,
          student_name: s ? `${s.first_name || ''} ${s.last_name || ''}`.trim() : '',
          branch_name: (bm.get(String(r.branch_id)) as any)?.name, term_name: (tmm.get(String(r.term_id)) as any)?.name,
        };
      });
    },
    staleTime: 30 * 1000,
  });

  if (isError || !allRows) return null;
  // /access has no Mark seen: show only the last 14 days, newest per student+term.
  const rows = mode === 'access'
    ? (() => { const cut = Date.now() - 14 * 864e5; const seen = new Set<string>();
        return allRows.filter((r) => { if (new Date(r.created_at).getTime() < cut) return false;
          const k = `${r.student_id}|${r.term_id}`; if (seen.has(k)) return false; seen.add(k); return true; }); })()
    : allRows;

  const markSeen = async (id: string) => {
    const { error } = mode === 'access'
      ? await (supabase as any).rpc('access_grading_override_mark_seen', { p_password: pw(), p_id: id })
      : await (supabase as any).from('grading_override_log').update({ seen_at: new Date().toISOString(), seen_by: 'superadmin' }).eq('id', id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ['grading-overrides'] });
  };

  const unseen = rows.filter((r) => !r.seen_at).length;

  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-base flex items-center gap-2">
          Grading fee overrides {unseen > 0 && <Badge variant="destructive">{unseen} new</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">No overrides yet.</p>
          : rows.map((r) => (
            <div key={r.id} className={`flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm ${r.seen_at ? 'opacity-70' : ''}`}>
              <div className="min-w-0">
                <div className="font-medium break-words">
                  {r.student_id && r.student_name ? <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setProfileId(r.student_id)}>{r.student_name}</button> : (r.student_name || '')}{r.invoice_id && r.invoice_number && <> · <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setInvoiceView({ id: r.invoice_id, number: r.invoice_number })}>{r.invoice_number}</button></>} {r.removed_at && <Badge variant="outline" className="ml-1">Removed</Badge>}
                </div>
                <div className="text-xs text-muted-foreground break-words">
                  {r.branch_name} · {r.term_name} · {r.paid_weeks ?? '?'} of {r.term_weeks ?? '?'} weeks paid · by {r.password_label || 'staff'} · {formatDateTime(r.created_at)}
                </div>
              </div>
              {mode === 'superadmin' && !r.seen_at
                ? <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => markSeen(r.id)}>Mark seen</Button>
                : null}
            </div>
          ))}
      </CardContent>
      <StudentProfileDialog studentId={profileId} open={!!profileId} onOpenChange={(o) => !o && setProfileId(null)} />
      <InvoiceDetailDialog invoiceId={invoiceView?.id ?? null} invoiceNumber={invoiceView?.number ?? null} open={!!invoiceView} onOpenChange={(o) => !o && setInvoiceView(null)} />
    </Card>
  );
};

export default GradingOverridesList;
