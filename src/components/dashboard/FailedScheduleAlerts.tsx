/**
 * /hello payments that went through but whose chosen lesson times could not be saved
 * (last 30 days). Superadmin reads the events directly; /access reads them through the
 * all-branch password, so both pages list the same bookings to fix by hand.
 */
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CalendarX } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { formatDateTime } from '@/utils/dateFormat';
import { StudentLink, InvoiceLink } from '@/components/common/approvals/ApprovalLinks';

interface Failure {
  id: string; created_at: string; error: string | null;
  invoice_id: string | null; invoice_number: string | null; student_id: string | null; student_name: string | null;
}

const loadForSuperadmin = async (): Promise<Failure[]> => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('public_chat_events')
    .select('id, session_id, payload, created_at')
    .eq('step', 'planned_schedule_failed')
    .gte('created_at', since)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const events = (data || []) as any[];
  const invoiceIds = [...new Set(events.map((e) => e.payload?.invoice_id).filter(Boolean))];
  let invoiceMap = new Map<string, any>();
  if (invoiceIds.length > 0) {
    const { data: invoices } = await supabase
      .from('invoices')
      .select('id, invoice_number, student_id, students(first_name, last_name)')
      .in('id', invoiceIds);
    invoiceMap = new Map((invoices || []).map((i: any) => [i.id, i]));
  }
  return events.map((e) => {
    const inv = invoiceMap.get(e.payload?.invoice_id);
    return {
      id: e.id, created_at: e.created_at, error: e.payload?.error ?? null,
      invoice_id: inv?.id ?? null, invoice_number: inv?.invoice_number ?? null, student_id: inv?.student_id ?? null,
      student_name: inv?.students ? `${inv.students.first_name || ''} ${inv.students.last_name || ''}`.trim() : null,
    };
  });
};

const loadForAccess = async (): Promise<Failure[]> => {
  const { data, error } = await (supabase as any).rpc('access_failed_schedule_alerts', { p_password: sessionStorage.getItem('access_pw_v1') || '' });
  if (error) throw error;
  return (data || []) as Failure[];
};

const FailedScheduleAlerts: React.FC<{ mode?: 'superadmin' | 'access' | undefined }> = ({ mode = 'superadmin' }) => {
  const { data: failures = [] } = useQuery({
    queryKey: ['planned-schedule-failures', mode],
    queryFn: mode === 'access' ? loadForAccess : loadForSuperadmin,
    retry: false,
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  if (failures.length === 0) return null;

  return (
    <Card className="border-red-200 bg-red-50 dark:bg-red-950/20 dark:border-red-800">
      <CardHeader className="px-3 py-3 sm:px-6 sm:py-4 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
          <CalendarX className="w-4 h-4 text-red-600" />
          Lesson Bookings Needing Attention
          <Badge variant="destructive" className="text-xs">{failures.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6 space-y-2">
        <p className="text-xs text-muted-foreground">
          These /hello payments went through, but saving the chosen lesson times failed. Please confirm the schedule with the parent and book the lessons manually.
        </p>
        {failures.map((f) => (
          <div key={f.id} className="p-2.5 sm:p-3 bg-background rounded-lg border text-sm">
            <p className="flex flex-wrap items-center gap-x-2 font-medium">
              {f.invoice_id
                ? <InvoiceLink invoiceId={f.invoice_id} invoiceNumber={f.invoice_number} />
                : <span>Unknown invoice</span>}
              {f.student_name && <StudentLink name={f.student_name} studentId={f.student_id} invoiceId={f.invoice_id} className="font-normal" />}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {formatDateTime(new Date(f.created_at))}
              {f.error && <span className="block truncate">Error: {f.error}</span>}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

export default FailedScheduleAlerts;
