/** Pending overpayments. Branch staff, superadmin (signed in) or the all-branch /access password decides where the money goes. */
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Coins, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { ApprovalLinksProvider, StudentLink, InvoiceLink } from './approvals/ApprovalLinks';
import ApprovalMoney, { currencyFor } from './approvals/ApprovalMoney';
import { formatDate, formatDateTime } from '@/utils/dateFormat';
import { currencyForCountry, formatCurrency } from '@/utils/currencyUtils';

type Mode = 'superadmin' | 'access';
const pw = () => sessionStorage.getItem('access_pw_v1') || '';
const rpc = (name: string, args: Record<string, unknown>) => (supabase as any).rpc(name, args);

const listFn = (m: Mode) => m === 'access' ? rpc('access_overpayment_requests', { p_password: pw() }) : rpc('admin_overpayment_requests', {});
const targetsFn = (m: Mode, id: string) => m === 'access' ? rpc('access_overpayment_targets', { p_password: pw(), p_id: id }) : rpc('admin_overpayment_targets', { p_id: id });
const decideFn = (m: Mode, a: Record<string, unknown>) => m === 'access' ? rpc('access_overpayment_decide', { p_password: pw(), ...a }) : rpc('admin_resolve_overpayment', a);

const ORIGIN: Record<string, string> = { auto_scan: 'Auto check', invoice_edit: 'Invoice edit', proof_scan: 'Proof check' };

const OverpaymentRequestsList: React.FC<{ mode: Mode; onCount?: ((n: number) => void) | undefined }> = ({ mode, onCount }) => {
  const qc = useQueryClient();
  const [open, setOpen] = useState<any | null>(null);
  const { data = [], isError } = useQuery({
    queryKey: ['overpayment-requests', mode],
    retry: false,
    queryFn: async () => { const { data, error } = await listFn(mode); if (error) throw error; return (data || []) as any[]; },
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => { onCount?.(data.length); }, [data.length]);
  if (isError || data.length === 0) return null;
  return (
    <ApprovalLinksProvider><Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Coins className="h-4 w-4 text-emerald-600" /> Overpayments to approve
          <Badge variant="destructive" className="text-[10px]">{data.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {data.map((r) => {
          const cur = currencyForCountry(r.country);
          return (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-md p-2 text-xs">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">Overpayment</Badge>
                  <StudentLink name={r.student_name || 'Student'} studentId={r.student_id} className="font-medium" />
                  {r.invoice_id && <InvoiceLink invoiceId={r.invoice_id} invoiceNumber={r.invoice_number} />}
                  {r.branch_name && <span className="text-muted-foreground">{r.branch_name}</span>}
                </div>
                <p className="text-[11px]"><span className="text-muted-foreground">Request </span>Decide where the extra {formatCurrency(Number(r.amount), cur)} goes (credit this student, a sibling, or another invoice)</p>
                {r.proof_amount != null && <p className="text-[11px] text-destructive">Proof {formatCurrency(Number(r.proof_amount), cur)} · transfer allocated {formatCurrency(Number(r.allocated_total), cur)} · credit review pending</p>}
                <ApprovalMoney currency={currencyFor(r.country)} invoiceTotal={r.invoice_total} paid={r.paid_total} requested={r.amount} requestedLabel="Overpaid" />
                <p className="text-[11px] text-muted-foreground">{ORIGIN[r.origin] || 'Staff request'} · {formatDateTime(r.created_at)}</p>
              </div>
              <Button size="sm" className="h-7 text-xs" onClick={() => setOpen(r)}>Resolve</Button>
            </div>
          );
        })}
      </CardContent>
      <ResolveDialog mode={mode} row={open} onClose={() => setOpen(null)}
        onDone={() => { qc.invalidateQueries({ queryKey: ['overpayment-requests'] }); qc.invalidateQueries({ queryKey: ['pending-invoice-action-requests'] }); qc.invalidateQueries({ queryKey: ['notifications'] }); qc.invalidateQueries({ queryKey: ['school-fees-list'] }); }} />
    </Card></ApprovalLinksProvider>
  );
};

const ResolveDialog: React.FC<{ mode: Mode; row: any | null; onClose: () => void; onDone: () => void }> = ({ mode, row, onClose, onDone }) => {
  const [choice, setChoice] = useState<string>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { data: targets, isLoading } = useQuery({
    queryKey: ['overpayment-targets', mode, row?.id],
    enabled: !!row,
    queryFn: async () => { const { data, error } = await targetsFn(mode, row.id); if (error) throw error; return data as { students: any[]; invoices: any[] }; },
  });
  React.useEffect(() => { setChoice(''); setNote(''); }, [row?.id]);
  if (!row) return null;
  const cur = currencyForCountry(row.country);
  const amt = Number(row.amount);

  const submit = async () => {
    const [kind, id] = choice.split(':');
    if (!kind) { toast.error('Choose where the overpayment goes'); return; }
    if (kind === 'reject' && !note.trim()) { toast.error('Add a note for rejecting'); return; }
    setBusy(true);
    const args = kind === 'student' ? { p_id: row.id, p_action: 'credit', p_student_id: id, p_reason: note || null }
      : kind === 'invoice' ? { p_id: row.id, p_action: 'invoice', p_invoice_id: id, p_reason: note || null }
      : { p_id: row.id, p_action: 'reject', p_reason: note };
    const { data, error } = await decideFn(mode, args);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(kind === 'reject' ? 'Overpayment rejected'
      : kind === 'invoice' ? `${formatCurrency(Number(data?.applied || 0), cur)} applied to ${data?.invoice_number}${Number(data?.credit_left) > 0 ? ` · ${formatCurrency(Number(data.credit_left), cur)} left as credit` : ''}`
      : `${formatCurrency(amt, cur)} added to student credits`);
    onDone(); onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Resolve overpayment</DialogTitle>
          <DialogDescription className="text-xs">
            {row.student_name} · {row.invoice_number} · paid {formatCurrency(Number(row.paid_total || 0), cur)} for {formatCurrency(Number(row.invoice_total || 0), cur)} · <b>over {formatCurrency(amt, cur)}</b>
          </DialogDescription>
        </DialogHeader>
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : (
          <RadioGroup value={choice} onValueChange={setChoice} className="space-y-1 text-xs">
            <div className="font-medium">Add as credit to</div>
            {(targets?.students || []).map((s) => (
              <label key={s.id} className="flex items-center gap-2 cursor-pointer">
                <RadioGroupItem value={`student:${s.id}`} /> {s.name}{s.is_self ? ' (this student)' : ' (sibling)'}{s.branch_name ? ` · ${s.branch_name}` : ''}
              </label>
            ))}
            <div className="font-medium pt-2">Pay another open invoice</div>
            {(targets?.invoices || []).length === 0 && <div className="text-muted-foreground">No open invoices for this family.</div>}
            {(targets?.invoices || []).map((i) => (
              <label key={i.id} className="flex items-center gap-2 cursor-pointer">
                <RadioGroupItem value={`invoice:${i.id}`} />
                {i.invoice_number} · {i.student_name} · {formatDate(i.issue_date)} · due {formatCurrency(Number(i.balance_due), cur)}
                {amt > Number(i.balance_due) && <span className="text-muted-foreground">(rest becomes credit)</span>}
              </label>
            ))}
            <div className="pt-2" />
            <label className="flex items-center gap-2 cursor-pointer text-destructive">
              <RadioGroupItem value="reject" /> Reject (not a real overpayment)
            </label>
          </RadioGroup>
        )}
        <div>
          <Label className="text-xs">Note</Label>
          <Textarea rows={2} className="text-xs" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button size="sm" onClick={submit} disabled={busy || !choice}>{busy && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}Confirm</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default OverpaymentRequestsList;
