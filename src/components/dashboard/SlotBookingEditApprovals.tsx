import ApprovalRow from '@/components/common/approvals/ApprovalRow';
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Check, X, CalendarClock, AlertCircle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime } from '@/utils/dateFormat';
import {
  getPendingEditRequests,
  approveEditRequest,
  rejectEditRequest,
  type SlotBookingEditRequest,
} from '@/services/slotBookingEditRequestService';

const SlotBookingEditApprovals: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: requests = [], isLoading, error } = useQuery({
    queryKey: ['pending-slot-edit-requests'],
    queryFn: getPendingEditRequests,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const approveMutation = useMutation({
    mutationFn: (requestId: string) => approveEditRequest(requestId, user?.employeeId || 'superadmin'),
    onSuccess: () => {
      toast.success('Edit request approved and executed');
      queryClient.invalidateQueries({ queryKey: ['pending-slot-edit-requests'] });
      queryClient.invalidateQueries({ queryKey: ['pending-edit-requests-count'] });
      queryClient.invalidateQueries({ queryKey: ['branch-casual-schedule'] });
    },
    onError: (err: Error) => toast.error(`Failed to approve: ${err.message}`),
  });

  const rejectMutation = useMutation({
    mutationFn: (requestId: string) => rejectEditRequest(requestId, user?.employeeId || 'superadmin'),
    onSuccess: () => {
      toast.success('Edit request rejected');
      queryClient.invalidateQueries({ queryKey: ['pending-slot-edit-requests'] });
      queryClient.invalidateQueries({ queryKey: ['pending-edit-requests-count'] });
    },
    onError: (err: Error) => toast.error(`Failed to reject: ${err.message}`),
  });

  const handleApprove = (id: string) => {
    if (confirm('Approve this edit request? The change will be executed immediately.')) {
      approveMutation.mutate(id);
    }
  };

  const handleReject = (id: string) => {
    if (confirm('Reject this edit request?')) {
      rejectMutation.mutate(id);
    }
  };

  const formatDate = (dateString: string) =>formatDateTime(
    new Date(dateString));

  // Hide when empty and not loading
  if (!isLoading && !error && requests.length === 0) {
    return null;
  }

  if (error) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-destructive" />
            Slot Booking Edit Requests
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 text-destructive text-sm">
            <AlertCircle className="w-4 h-4" />
            <span>Failed to load edit requests</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-orange-500" />
          Slot Booking Edit Requests
          {requests.length > 0 && (
            <Badge variant="destructive" className="text-xs ml-1">{requests.length}</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map(i => (
              <div key={i} className="flex items-center justify-between p-2 border rounded">
                <Skeleton className="h-4 w-32" />
                <div className="flex gap-1"><Skeleton className="h-7 w-7" /><Skeleton className="h-7 w-7" /></div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {requests.map(req => (
              <ApprovalRow key={req.id} type="Booking change"
                title={<span className="font-medium">{req.requested_by}</span>}
                request={<>{req.request_type === 'cancel' ? 'Cancel booking' : req.request_type === 'branch_change' ? `Move booking to ${req.new_branch_name || '—'}` : `Swap booking to ${req.new_employee_name || '—'}`}{req.reason ? ` — ${req.reason}` : ''}</>}
                meta={req.created_at ? formatDateTime(req.created_at) : undefined}
                busy={approveMutation.isPending || rejectMutation.isPending}
                onApprove={() => handleApprove(req.id)} onReject={() => handleReject(req.id)} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default SlotBookingEditApprovals;
