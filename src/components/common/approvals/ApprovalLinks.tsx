/**
 * Clickable student name and invoice number for approval cards on the
 * Superadmin dashboard, matching /access Summary. Wrap a page in
 * <ApprovalLinksProvider>; links outside it fall back to plain text.
 */
import React, { createContext, useContext, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import StudentProfileDialog from '@/components/grading-list/StudentProfileDialog';
import InvoiceDetailDialog from '@/components/grading-list/InvoiceDetailDialog';

type Ctx = { openStudent: (id: string) => void; openInvoice: (id: string, n?: string | null) => void };
const LinksCtx = createContext<Ctx | null>(null);

export const ApprovalLinksProvider: React.FC<{ children: React.ReactNode; readOnly?: boolean | undefined }> = ({ children, readOnly = false }) => {
  const [studentId, setStudentId] = useState<string | null>(null);
  const [inv, setInv] = useState<{ id: string; number?: string | null | undefined } | null>(null);
  return (
    <LinksCtx.Provider value={{ openStudent: setStudentId, openInvoice: (id, number) => setInv({ id, number }) }}>
      {children}
      <StudentProfileDialog readOnly={readOnly} studentId={studentId} open={!!studentId} onOpenChange={(o) => !o && setStudentId(null)} />
      <InvoiceDetailDialog readOnly={readOnly} invoiceId={inv?.id ?? null} invoiceNumber={inv?.number ?? null} open={!!inv} onOpenChange={(o) => !o && setInv(null)} />
    </LinksCtx.Provider>
  );
};

/** Opens the invoice view window; null outside <ApprovalLinksProvider>. */
export const useOpenInvoice = () => useContext(LinksCtx)?.openInvoice ?? null;

const linkCls = 'text-left text-primary underline-offset-2 hover:underline';

/** Student name; when only the invoice is known, the student is looked up on click. */
export const StudentLink: React.FC<{ name?: string | null | undefined; studentId?: string | null | undefined; invoiceId?: string | null | undefined; className?: string | undefined }> = ({ name, studentId, invoiceId, className }) => {
  const ctx = useContext(LinksCtx);
  const label = name || '—';
  if (!ctx || (!studentId && !invoiceId)) return <span className={className}>{label}</span>;
  const open = async (e: React.MouseEvent) => {
    e.stopPropagation();
    let id = studentId || null;
    if (!id && invoiceId) {
      const { data } = await supabase.from('invoices').select('student_id').eq('id', invoiceId).maybeSingle();
      id = (data as any)?.student_id || null;
    }
    if (id) ctx.openStudent(id);
  };
  return <button type="button" title="View student details" className={`${linkCls} ${className || ''}`} onClick={open}>{label}</button>;
};

export const InvoiceLink: React.FC<{ invoiceId?: string | null | undefined; invoiceNumber?: string | null | undefined; className?: string | undefined }> = ({ invoiceId, invoiceNumber, className }) => {
  const ctx = useContext(LinksCtx);
  if (!ctx || !invoiceId) return <span className={`font-mono ${className || ''}`}>{invoiceNumber || '—'}</span>;
  return (
    <button type="button" title="View invoice" className={`${linkCls} font-mono ${className || ''}`}
      onClick={(e) => { e.stopPropagation(); ctx.openInvoice(invoiceId, invoiceNumber); }}>{invoiceNumber || 'View'}</button>
  );
};
