/**
 * Slot Booking Approvals Component
 * Displays pending slot bookings for superadmin approval
 */

import ApprovalRow from '@/components/common/approvals/ApprovalRow';
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Check, X, Clock, AlertCircle, CheckCheck } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getAllSlotBookings, updateSlotBookingStatus } from '@/services/slotBookingService';
import { formatDate } from '@/utils/dateFormat';

const SlotBookingApprovals: React.FC = () => {
  const queryClient = useQueryClient();

  const { data: pendingBookings = [], isLoading, error } = useQuery({
    queryKey: ['pending-booking-approvals'],
    queryFn: async () => {
      const allBookings = await getAllSlotBookings();
      return allBookings.filter(b => b.status === 'pending');
    },
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  const approveMutation = useMutation({
    mutationFn: (bookingId: string) => updateSlotBookingStatus(bookingId, 'approved', 'Superadmin'),
    onSuccess: () => {
      toast.success('Booking approved');
      queryClient.invalidateQueries({ queryKey: ['pending-booking-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['slot-bookings'] });
    },
    onError: (error: Error) => {
      toast.error(`Failed to approve booking: ${error.message}`);
    }
  });

  const rejectMutation = useMutation({
    mutationFn: (bookingId: string) => updateSlotBookingStatus(bookingId, 'rejected', 'Superadmin'),
    onSuccess: () => {
      toast.success('Booking rejected');
      queryClient.invalidateQueries({ queryKey: ['pending-booking-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['slot-bookings'] });
    },
    onError: (error: Error) => {
      toast.error(`Failed to reject booking: ${error.message}`);
    }
  });

  const approveAllMutation = useMutation({
    mutationFn: async () => {
      const results = await Promise.all(
        pendingBookings.map(b => updateSlotBookingStatus(b.id, 'approved', 'Superadmin'))
      );
      return results;
    },
    onSuccess: () => {
      toast.success(`All ${pendingBookings.length} bookings approved`);
      queryClient.invalidateQueries({ queryKey: ['pending-booking-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['slot-bookings'] });
    },
    onError: (error: Error) => {
      toast.error(`Failed to approve all: ${error.message}`);
    }
  });

  const handleApprove = (bookingId: string) => {
    approveMutation.mutate(bookingId);
  };

  const handleReject = (bookingId: string) => {
    if (confirm('Are you sure you want to reject this booking?')) {
      rejectMutation.mutate(bookingId);
    }
  };

  const handleApproveAll = () => {
    if (confirm(`Approve all ${pendingBookings.length} pending bookings?`)) {
      approveAllMutation.mutate();
    }
  };
  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-purple-500" />
            Slot Booking Approvals
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-4 h-4" />
            <span>Failed to load bookings</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (pendingBookings.length === 0 && !isLoading) {
    return null;
  }

  const isPending = approveMutation.isPending || rejectMutation.isPending || approveAllMutation.isPending;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-purple-500" />
              Slot Booking Approvals
              {pendingBookings.length > 0 && (
                <Badge variant="secondary" className="ml-2 bg-purple-100 text-purple-800">
                  {pendingBookings.length} pending
                </Badge>
              )}
            </CardTitle>
            <CardDescription>
              Review and approve or reject slot bookings
            </CardDescription>
          </div>
          {pendingBookings.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleApproveAll}
              disabled={isPending}
              className="text-green-600 hover:text-green-700 hover:bg-green-50"
            >
              <CheckCheck className="h-4 w-4 mr-2" />
              Approve All
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between p-3 border rounded-lg">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-48" />
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-8 w-8" />
                  <Skeleton className="h-8 w-8" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {pendingBookings.map((booking) => (
              <ApprovalRow key={booking.id} type="Slot booking"
                title={<><span className="font-medium">{booking.employeeName}</span><span className="text-xs text-muted-foreground">{booking.branchName}</span></>}
                request={<>Work at {booking.branchName} on {formatDate(booking.date)}{booking.notes ? ` — ${booking.notes}` : ''}</>}
                busy={isPending}
                onApprove={() => handleApprove(booking.id)} onReject={() => handleReject(booking.id)} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default SlotBookingApprovals;
