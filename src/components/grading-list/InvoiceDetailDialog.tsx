/**
 * Read-only invoice card used across the public /access lists.
 * Renders the invoice PDF preview with Open / Print and Download actions.
 */
import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { DollarSign, Loader2, Pencil, Trash2, Undo2 } from 'lucide-react';
import RefundAsCreditDialog from '@/components/sales/RefundAsCreditDialog';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import InvoiceDialog from '@/components/sales/InvoiceDialog';
import { deleteInvoice, cancelInvoice, createAccessInvoice } from '@/services/invoiceService';
import CreatePaymentDialog from '@/components/sales/CreatePaymentDialog';
import AccessRecordPaymentDialog from './AccessRecordPaymentDialog';
import { getPublicInvoiceFull } from '@/services/publicInvoiceService';
import { getInvoicePDFBlob } from '@/utils/invoicePDFGenerator';
import { formatDate } from '@/utils/dateFormat';
import PdfPagesPreview from '@/components/common/PdfPagesPreview';
import InvoicePaymentsList from './InvoicePaymentsList';
import InvoiceRefundChoiceField from '@/components/common/InvoiceRefundChoice';

interface Props {
  invoiceId: string | null;
  invoiceNumber?: string | null | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Hide edit/delete/payment/refund actions (view-only access). */
  readOnly?: boolean | undefined;
}

const InvoiceDetailContent: React.FC<Props> = ({
  readOnly = false,
  invoiceId,
  invoiceNumber,
  open,
  onOpenChange,
}) => {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [number, setNumber] = useState<string | null>(invoiceNumber ?? null);
  const [summary, setSummary] = useState<string>('');
  const [detail, setDetail] = useState<any>(null);
  const [pending, setPending] = useState<{ edit_pending: boolean; delete_pending: boolean; refund_item_ids?: string[] | undefined }>({ edit_pending: false, delete_pending: false });
  const [refundOpen, setRefundOpen] = useState(false);
  const [action, setAction] = useState<null | 'edit' | 'delete'>(null);
  const [text, setText] = useState('');
  const [requestedRefund, setRequestedRefund] = useState<'credit' | 'none' | null>(null);
  const [busy, setBusy] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [detailsOnly, setDetailsOnly] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const { user, userrole } = useAuth();
  const isSuperadmin = userrole === 'superadmin';
  // Only superadmins use direct-table forms; any other signed-in account falls back to password-checked RPCs (RLS would hide the invoice).
  const signedIn = !!user && isSuperadmin;

  const loadPending = async () => {
    if (!invoiceId) return;
    const { data } = await (supabase as any).rpc('get_invoice_pending_requests', { p_invoice_id: invoiceId });
    if (data) setPending(data);
  };

  const isPaid = ['paid', 'verified', 'partially_paid'].includes(String(detail?.status || '')) || Number(detail?.amount_paid || 0) > 0;

  const isDraft = String(detail?.status || '') === 'draft';
  const direct = isSuperadmin || isDraft;
  const isExternal = !!detail?.customer_type && detail.customer_type !== 'student';
  const canRefund = isPaid && !isExternal && !['cancelled', 'refunded'].includes(String(detail?.status || ''));
  const refundPending = (pending.refund_item_ids?.length || 0) > 0;

  const handleEditClick = () => { setDetailsOnly(false); setEditorOpen(true); };
  // Currency follows the invoice's own country: branch first, then its template (external invoices have no branch row loaded).
  const invoiceCountry = String(detail?.branch?.country || detail?.branch_country || detail?.template?.country || '');
  const balance = Number(detail?.balance_due ?? (Number(detail?.total_amount || 0) - Number(detail?.amount_paid || 0)));
  const canRecordPayment = !!detail && balance > 0.005 && !['cancelled', 'refunded', 'void', 'paid', 'verified'].includes(String(detail?.status || ''));
  const [payOpen, setPayOpen] = useState(false);

  const submitAction = async (refundChoice = true) => {
    if (!invoiceId || !action) return;
    if (!(action === 'delete' && isDraft) && !text.trim()) { toast.error(action === 'edit' ? 'Describe the change' : 'Enter a reason'); return; }
    if (action === 'delete' && !isSuperadmin && isPaid && !isDraft && !requestedRefund) {
      toast.error('Choose refund as student credits or no refund');
      return;
    }
    setBusy(true);
    try {
      if (action === 'delete' && isSuperadmin) {
        if (isPaid) {
          await cancelInvoice(invoiceId, { refund: refundChoice, reason: text.trim() });
          toast.success(refundChoice ? 'Invoice cancelled and refunded to credit' : 'Invoice cancelled with no refund');
        } else {
          await deleteInvoice(invoiceId);
          toast.success('Invoice deleted');
        }
        setAction(null); onOpenChange(false); return;
      }
      if (action === 'delete' && isDraft) {
        if (signedIn) await deleteInvoice(invoiceId);
        else {
          const { error } = await (supabase as any).rpc('access_delete_draft_invoice', { p_password: sessionStorage.getItem('access_pw_v1') || '', p_invoice_id: invoiceId, p_reason: text || null });
          if (error) throw error;
        }
        toast.success('Draft invoice deleted');
        setAction(null); onOpenChange(false); return;
      }
      const fn = action === 'edit' ? 'submit_access_invoice_edit_request' : 'submit_access_invoice_deletion_request';
      const args: any = action === 'edit'
        ? { p_invoice_id: invoiceId, p_note: text, p_actor: user?.email || null }
        : {
          p_invoice_id: invoiceId,
          p_reason: text,
          p_actor: user?.email || null,
          p_refund: isPaid ? requestedRefund === 'credit' : null,
          p_password: sessionStorage.getItem('access_pw_v1') || '',
        };
      const { error } = await (supabase as any).rpc(fn, args);
      if (error) throw error;
      toast.success('Sent to superadmin for approval');
      setAction(null); loadPending();
    } catch (e: any) { toast.error(e?.message || 'Failed'); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setUrl(null);
    setDetail(null);
    setPending({ edit_pending: false, delete_pending: false });
    setError(null);
    setNumber(invoiceNumber ?? null);
    setSummary('');
    if (!open || !invoiceId) return;
    setLoading(true);
    (async () => {
      try {
        loadPending();
        const detail = await getPublicInvoiceFull(invoiceId);
        if (!cancelled) setDetail(detail);
        if (!detail) throw new Error('Invoice not found');
        const blob = await getInvoicePDFBlob(detail);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setNumber(detail.invoice_number || invoiceNumber || null);
        setSummary(
          [
            detail.student?.name,
            detail.issue_date ? formatDate(new Date(detail.issue_date)) : null,
            detail.status,
          ]
            .filter(Boolean)
            .join(' · '),
        );
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Could not load invoice');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, invoiceId, invoiceNumber, reloadKey]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-base">Invoice {number || ''}</DialogTitle>
          <DialogDescription className="text-xs">{summary || 'Invoice details'}</DialogDescription>
          {(pending.edit_pending || pending.delete_pending) && (
            <div className="flex flex-wrap gap-1 pt-1">
              {pending.edit_pending && <Badge variant="secondary" className="text-[10px]">Edit pending approval</Badge>}
              {pending.delete_pending && <Badge variant="secondary" className="text-[10px]">Delete pending approval</Badge>}
            </div>
          )}
        </DialogHeader>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading invoice…
          </div>
        ) : error ? (
          <p className="py-10 text-center text-xs text-destructive">{error}</p>
        ) : url ? (
          <PdfPagesPreview url={url} />
        ) : null}
        {invoiceId && detail && (
          <InvoicePaymentsList
            invoiceId={invoiceId}
            signedIn={signedIn}
            reloadKey={reloadKey}
            balance={Math.max(0, balance)}
            currency={invoiceCountry.toLowerCase().startsWith('au') ? 'A$' : 'S$'}
          />
        )}
        {action && (
          <div className="space-y-2 rounded-md border p-3">
            <p className="text-xs font-medium">
              {action === 'edit' ? 'Describe the change needed' : (isDraft && !isSuperadmin) ? 'Delete this draft invoice?' : isSuperadmin
                ? (isPaid ? `Cancel this invoice? Choose whether to refund $${Number(detail?.amount_paid || 0).toFixed(2)} to student credit or retain it with no refund.` : 'Delete this invoice with its items, entitlements, bookings and payments?')
                : 'Why should this invoice be deleted?'}
            </p>
            {detail && (
              <p className="text-[11px] text-muted-foreground">
                {detail.invoice_number} · {detail.student?.name} · Total ${Number(detail.total_amount).toFixed(2)} · Paid ${Number(detail.amount_paid).toFixed(2)}
              </p>
            )}
            <Textarea value={text} onChange={(e) => setText(e.target.value)} className="text-xs" rows={3} placeholder={action === 'edit' ? 'e.g. Change 1x Weekend to 2x Weekend' : isDraft ? 'Reason (optional)' : 'Reason'} />
            {action === 'delete' && !isSuperadmin && isPaid && !isDraft && (
              <InvoiceRefundChoiceField
                idPrefix="access-delete-refund"
                paid={Number(detail?.amount_paid || 0)}
                value={requestedRefund}
                onChange={setRequestedRefund}
                currency={invoiceCountry.toLowerCase().startsWith('au') ? 'AUD' : 'SGD'}
                disabled={busy}
              />
            )}
            {!direct && <p className="text-[11px] text-muted-foreground">This goes to a superadmin for approval. The invoice stays unchanged until then.</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" className="text-xs" onClick={() => setAction(null)} disabled={busy}>Cancel</Button>
              {action === 'delete' && isSuperadmin && isPaid && (
                <Button variant="outline" size="sm" className="text-xs text-destructive" onClick={() => submitAction(false)} disabled={busy}>
                  {busy && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                  Cancel & no refund
                </Button>
              )}
              <Button variant={action === 'delete' ? 'destructive' : 'default'} size="sm" className="text-xs" onClick={() => submitAction()} disabled={busy || (action === 'delete' && !isSuperadmin && isPaid && !isDraft && !requestedRefund)}>
                {busy && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
                {action === 'delete' && direct ? (isSuperadmin && isPaid ? 'Cancel & refund' : 'Delete') : 'Send for approval'}
              </Button>
            </div>
          </div>
        )}
        <DialogFooter className="gap-2 flex-wrap">
          {detail && !action && !readOnly && (
            <>
              <Button variant="outline" size="sm" className="text-xs" onClick={handleEditClick}>
                <Pencil className="mr-1 h-3 w-3" /> Edit
              </Button>
              <Button variant="outline" size="sm" className="text-xs text-destructive" onClick={() => { setText(''); setRequestedRefund(null); setAction('delete'); }} disabled={!isSuperadmin && pending.delete_pending}>
                <Trash2 className="mr-1 h-3 w-3" /> {!isSuperadmin && pending.delete_pending ? 'Delete pending' : 'Delete'}
              </Button>
              {canRecordPayment && (signedIn ? (
                <CreatePaymentDialog
                  trigger={<Button variant="outline" size="sm" className="text-xs"><DollarSign className="mr-1 h-3 w-3" /> Record Payment</Button>}
                  preSelectedInvoiceId={invoiceId || undefined}
                  onPaymentCreated={() => setReloadKey((k) => k + 1)}
                />
              ) : (
                <Button variant="outline" size="sm" className="text-xs" onClick={() => setPayOpen(true)}>
                  <DollarSign className="mr-1 h-3 w-3" /> Record Payment
                </Button>
              ))}
              {canRefund && (
                <Button variant="outline" size="sm" className="text-xs" onClick={() => setRefundOpen(true)} disabled={refundPending}>
                  <Undo2 className="mr-1 h-3 w-3" /> {refundPending ? 'Refund pending' : 'Refund as credit'}
                </Button>
              )}
            </>
          )}
          {url && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={() => window.open(url, '_blank')}
              >
                Open / Print
              </Button>
              <Button
                size="sm"
                className="text-xs"
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${number || 'invoice'}.pdf`;
                  a.click();
                }}
              >
                Download PDF
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
      {refundOpen && invoiceId && (
        <RefundAsCreditDialog
          invoiceId={invoiceId}
          open={refundOpen}
          onOpenChange={setRefundOpen}
          publicMode={!signedIn}
          onRefunded={() => { setRefundOpen(false); loadPending(); setReloadKey((k) => k + 1); }}
        />
      )}
      {editorOpen && invoiceId && (
        <InvoiceDialog
          mode="edit"
          detailsOnly={detailsOnly}
          invoiceId={invoiceId}
          open={editorOpen}
          onOpenChange={(o) => { setEditorOpen(o); if (!o) { setReloadKey((k) => k + 1); } }}
          onInvoiceUpdated={() => { setReloadKey((k) => k + 1); loadPending(); }}
          onSubmitOverride={signedIn ? undefined : createAccessInvoice}
        />
      )}
      {payOpen && invoiceId && detail && (
        <AccessRecordPaymentDialog
          invoiceId={invoiceId}
          invoiceNumber={number || ''}
          balance={balance}
          country={invoiceCountry || null}
          onClose={() => setPayOpen(false)}
          onDone={() => { setPayOpen(false); setReloadKey((k) => k + 1); }}
        />
      )}
    </Dialog>
  );
};

// Remount all invoice-specific drafts and actions before rendering another invoice.
export const InvoiceDetailDialog: React.FC<Props> = (props) => (
  <InvoiceDetailContent key={`${props.invoiceId || 'none'}:${props.open}`} {...props} />
);
export default InvoiceDetailDialog;
