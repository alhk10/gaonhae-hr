/**
 * Superadmin approval section for student merge requests raised on /access.
 */
import ApprovalRow from '@/components/common/approvals/ApprovalRow';
import { StudentLink } from '@/components/common/approvals/ApprovalLinks';
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Check, X, Merge } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDate } from '@/utils/dateFormat';
import { useAuth } from '@/contexts/AuthContext';
import {
  getPendingStudentMergeRequests,
  approveStudentMergeRequest,
  rejectStudentMergeRequest,
} from '@/services/studentMergeRequestService';

const nameOf = (s: any) => `${s?.first_name || ''} ${s?.last_name || ''}`.trim().toUpperCase();

const StudentMergeApprovals: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const { data: requests = [] } = useQuery({
    queryKey: ['pending-student-merge-requests'],
    queryFn: getPendingStudentMergeRequests,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['pending-student-merge-requests'] });
    queryClient.invalidateQueries({ queryKey: ['pending-student-merge-count'] });
    queryClient.invalidateQueries({ queryKey: ['public-student-directory'] });
  };

  const approve = useMutation({
    mutationFn: (id: string) => approveStudentMergeRequest(id, user?.email || ''),
    onSuccess: (counts) => {
      const summary = Object.entries(counts || {})
        .filter(([, n]) => (n as number) > 0)
        .map(([k, n]) => `${k}: ${n}`)
        .join(', ');
      toast.success(`Students merged. ${summary || ''}`);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reject = useMutation({
    mutationFn: (id: string) => rejectStudentMergeRequest(id, user?.email || '', reason),
    onSuccess: () => {
      toast.success('Merge request rejected');
      setRejectOpen(false);
      setSelectedId(null);
      setReason('');
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (requests.length === 0) return null;

  return (
    <>
      <Card>
        <CardHeader className="px-3 py-3 sm:px-6 sm:py-4">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2">
            <Merge className="w-4 h-4" />
            Student Merge Requests
            <Badge variant="destructive" className="text-xs">{requests.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6 space-y-2">
          {requests.map((req: any) => {
            const snap = req.snapshot || {};
            const students: any[] = snap.students || [];
            const keep = students.find((s) => s.student_id === req.keep_id);
            const drops = students.filter((s) => s.student_id !== req.keep_id);
            return (
              <ApprovalRow key={req.id} type="Student merge"
                title={<StudentLink name={keep ? nameOf(keep) : String(req.keep_id)} studentId={req.keep_id} className="font-medium" />}
                request={<>Keep this record{keep?.student_number ? ` (${keep.student_number})` : ''}, merge in and remove {drops.length ? drops.map((d) => `${nameOf(d)}${d.student_number ? ` (${d.student_number})` : ''}`).join(', ') : `${req.drop_ids?.length || 0} record(s)`}</>}
                money={drops.length > 0 ? (
                  <div className="text-[11px] text-muted-foreground">
                    {drops.map((d) => (
                      <div key={d.student_id}>
                        {nameOf(d)} — {d.email || 'no email'} · {d.phone || 'no mobile'} · invoices {d.invoices_count ?? 0},
                        enrolments {d.enrollments_count ?? 0}, attendance {d.attendance_count ?? 0}, grading {d.grading_count ?? 0}
                      </div>
                    ))}
                  </div>) : undefined}
                meta={<>by {req.requested_by} · {formatDate(new Date(req.created_at))}</>}
                busy={approve.isPending || reject.isPending}
                onApprove={() => approve.mutate(req.id)} onReject={() => { setSelectedId(req.id); setRejectOpen(true); }} />
            );
          })}
        </CardContent>
      </Card>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Merge Request</DialogTitle>
            <DialogDescription>Provide a reason for rejecting this merge.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Reason (optional)</Label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for rejection..." />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => selectedId && reject.mutate(selectedId)}
              disabled={reject.isPending}
            >
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default StudentMergeApprovals;
