/**
 * Leave Approvals Component
 * Displays pending leave requests for superadmin approval
 */

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Check, X, Calendar, AlertCircle, ExternalLink } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getAllLeaveRequests, updateLeaveStatus } from '@/services/leaveService';
import { formatDate } from '@/utils/dateFormat';

const LeaveApprovals: React.FC = () => {
  const queryClient = useQueryClient();

  const { data: pendingLeave = [], isLoading, error } = useQuery({
    queryKey: ['pending-leave-approvals'],
    queryFn: async () => {
      const allLeave = await getAllLeaveRequests();
      return allLeave.filter(l => l.status === 'Pending');
    },
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const approveMutation = useMutation({
    mutationFn: (leaveId: number) => updateLeaveStatus(leaveId, 'Approved'),
    onSuccess: () => {
      toast.success('Leave request approved');
      queryClient.invalidateQueries({ queryKey: ['pending-leave-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['pending-leave-count'] });
      queryClient.invalidateQueries({ queryKey: ['leave-requests'] });
    },
    onError: (error: Error) => {
      toast.error(`Failed to approve leave: ${error.message}`);
    }
  });

  const rejectMutation = useMutation({
    mutationFn: (leaveId: number) => updateLeaveStatus(leaveId, 'Rejected'),
    onSuccess: () => {
      toast.success('Leave request rejected');
      queryClient.invalidateQueries({ queryKey: ['pending-leave-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['pending-leave-count'] });
      queryClient.invalidateQueries({ queryKey: ['leave-requests'] });
    },
    onError: (error: Error) => {
      toast.error(`Failed to reject leave: ${error.message}`);
    }
  });

  const handleApprove = (leaveId: number) => {
    if (confirm('Are you sure you want to approve this leave request?')) {
      approveMutation.mutate(leaveId);
    }
  };

  const handleReject = (leaveId: number) => {
    if (confirm('Are you sure you want to reject this leave request?')) {
      rejectMutation.mutate(leaveId);
    }
  };
  if (error) {
    return (
      <Card>
        <CardHeader className="px-3 py-3 sm:px-6 sm:py-4">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-500" />
            Leave Approvals
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6">
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="w-4 h-4" />
            <span>Failed to load leave requests</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (pendingLeave.length === 0 && !isLoading) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="px-3 py-3 sm:px-6 sm:py-4">
        <CardTitle className="text-sm sm:text-base flex items-center gap-2">
          <Calendar className="w-4 h-4 text-blue-500" />
          Leave Approvals
          {pendingLeave.length > 0 && (
            <Badge variant="secondary" className="bg-blue-100 text-blue-800 text-xs">
              {pendingLeave.length}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : (
          <>
            {/* Mobile card layout */}
            <div className="space-y-2">
              {pendingLeave.map((leave) => (
                <div key={leave.id} className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2 text-sm">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="text-[10px]">Leave</Badge><span className="font-medium">{leave.employeeName}</span></div>
                    <p className="text-[11px] break-words"><span className="text-muted-foreground">Request </span>{leave.type} {formatDate(leave.startDate)} – {formatDate(leave.endDate)} ({leave.days} day{Number(leave.days) === 1 ? '' : 's'}){leave.reason ? ` — ${leave.reason}` : ''}</p>
                    {leave.medicalCertificate && (
                      <a href={leave.medicalCertificate} target="_blank" rel="noopener noreferrer" className="text-[11px] text-primary underline">Medical certificate</a>
                    )}
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="sm" className="h-7 text-xs" onClick={() => handleApprove(leave.id)} disabled={approveMutation.isPending || rejectMutation.isPending}>Approve</Button>
                    <Button size="sm" variant="outline" className="h-7 text-xs text-destructive" onClick={() => handleReject(leave.id)} disabled={approveMutation.isPending || rejectMutation.isPending}>Reject</Button>
                  </div>
                </div>
              ))}
            </div>

          </>
        )}
      </CardContent>
    </Card>
  );
};

export default LeaveApprovals;
