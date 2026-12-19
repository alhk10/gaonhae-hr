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

interface Props { mode: 'access' | 'superadmin'; hideWhenEmpty?: boolean | undefined }

/** Staff discount overrides log. Access mode only renders for the all-branch password (RPC refuses others). */
const DiscountOverridesList: React.FC<Props> = ({ mode, hideWhenEmpty }) => {
  const qc = useQueryClient();
  const [profileId, setProfileId] = React.useState<string | null>(null);
  const [invoiceView, setInvoiceView] = React.useState<{ id: string; number: string } | null>(null);
  const [busyAll, setBusyAll] = React.useState(false);
  const pw = () => sessionStorage.getItem('access_pw_v1') || '';
  const { data: allRows, isError } = useQuery({
    queryKey: ['discount-overrides', mode],
    retry: false,
    queryFn: async () => {
      if (mode === 'access') {
        const { data, error } = await (supabase as any).rpc('access_discount_overrides', { p_password: pw() });
        if (error) throw error;
        return (data || []) as any[];
      }
      const { data, error } = await (supabase as any).from('invoice_discount_override_log')
        .select('*, students(first_name,last_name), branches(name), term_calendars(name)')
        .order('created_at', { ascending: false }).limit(300);
      if (error) throw error;
      const invIds = [...new Set(((data || []) as any[]).map((r) => r.invoice_id).filter(Boolean))];
      const { data: invs } = invIds.length ? await supabase.from('invoices').select('id, invoice_number').in('id', invIds) : { data: [] as any[] };
      const invMap = new Map(((invs || []) as any[]).map((i) => [String(i.id), i.invoice_number]));
      return ((data || []) as any[]).map((r) => ({
        ...r,
        student_name: `${r.students?.first_name || ''} ${r.students?.last_name || ''}`.trim(),
        invoice_number: invMap.get(String(r.invoice_id)),
        branch_name: r.branches?.name, term_name: r.term_calendars?.name,
      }));
    },
    staleTime: 30 * 1000,
  });

  if (isError || !allRows) return null;
  // Seen items are hidden on both pages (seen state is shared).
  const rows = allRows.filter((r: any) => !r.seen_at);

  // Hide the row at once; only this list changes, so nothing else on the page reloads.
  const hide = (ids: string[]) => {
    const prev = qc.getQueryData<any[]>(['discount-overrides', mode]);
    const at = new Date().toISOString();
    qc.setQueryData<any[]>(['discount-overrides', mode], (old) => (old || []).map((r) => (ids.includes(String(r.id)) ? { ...r, seen_at: at } : r)));
    return () => qc.setQueryData(['discount-overrides', mode], prev);
  };
  const markSeen = async (id: string) => {
    const undo = hide([String(id)]);
    const { error } = mode === 'access'
      ? await (supabase as any).rpc('access_discount_override_mark_seen', { p_password: pw(), p_id: id })
      : await (supabase as any).from('invoice_discount_override_log').update({ seen_at: new Date().toISOString(), seen_by: 'superadmin' }).eq('id', id);
    if (error) { undo(); toast.error(error.message); }
  };
  const markAllSeen = async () => {
    const ids = rows.map((r: any) => String(r.id));
    if (!ids.length || !window.confirm(`Mark all ${ids.length} discount overrides as seen?`)) return;
    setBusyAll(true);
    const undo = hide(ids);
    const { error } = mode === 'access'
      ? await (supabase as any).rpc('access_discount_override_mark_seen_many', { p_password: pw(), p_ids: ids })
      : await (supabase as any).from('invoice_discount_override_log').update({ seen_at: new Date().toISOString(), seen_by: 'superadmin' }).in('id', ids);
    setBusyAll(false);
    if (error) { undo(); toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ['discount-overrides'] });
  };

  const unseen = rows.filter((r) => !r.seen_at).length;

  if (hideWhenEmpty && rows.length === 0) return null;
  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-base flex items-center gap-2">
          Discount overrides {unseen > 0 && <Badge variant="destructive">{unseen} new</Badge>}
          {rows.length > 1 && <Button size="sm" variant="ghost" className="ml-auto h-7 text-xs" disabled={busyAll} onClick={markAllSeen}>Mark all as seen</Button>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">No overrides yet.</p>
          : rows.map((r) => (
            <div key={r.id} className={`flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm ${r.seen_at ? 'opacity-70' : ''}`}>
              <div className="min-w-0">
                <div className="font-medium break-words">
                  {r.student_id && r.student_name ? <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setProfileId(r.student_id)}>{r.student_name}</button> : (r.student_name || 'Student not chosen')} · ${Number(r.discount_amount || 0).toFixed(2)} off {r.product_name}{r.invoice_id && r.invoice_number && <> · <button type="button" className="text-primary underline-offset-2 hover:underline" onClick={() => setInvoiceView({ id: r.invoice_id, number: r.invoice_number })}>{r.invoice_number}</button></>}
                </div>
                <div className="text-xs text-muted-foreground break-words">
                  {[r.branch_name, r.term_name].filter(Boolean).join(' · ')} · by {r.password_label || 'staff'} · {formatDateTime(r.created_at)}
                  <div className="break-words">{r.reason}</div>
                </div>
              </div>
              {!r.seen_at
                ? <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => markSeen(r.id)}>Mark as seen</Button>
                : null}
            </div>
          ))}
      </CardContent>
      <StudentProfileDialog studentId={profileId} open={!!profileId} onOpenChange={(o) => !o && setProfileId(null)} />
      <InvoiceDetailDialog invoiceId={invoiceView?.id ?? null} invoiceNumber={invoiceView?.number ?? null} open={!!invoiceView} onOpenChange={(o) => !o && setInvoiceView(null)} />
    </Card>
  );
};

export default DiscountOverridesList;
