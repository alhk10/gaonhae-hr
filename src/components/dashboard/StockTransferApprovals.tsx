import ApprovalRow from '@/components/common/approvals/ApprovalRow';
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, XCircle, ArrowRightLeft, Loader2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getPendingTransferRequests, approveTransferRequest, rejectTransferRequest } from '@/services/inventoryTransferService';
import { useAuth } from '@/contexts/AuthContext';

import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/utils/dateFormat';

const StockTransferApprovals: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [processingId, setProcessingId] = React.useState<string | null>(null);

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['pending-transfer-requests'],
    queryFn: getPendingTransferRequests,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });

  if (requests.length === 0 && !isLoading) return null;

  const handleApprove = async (id: string) => {
    setProcessingId(id);
    const success = await approveTransferRequest(id, user?.email || '');
    if (success) {
      queryClient.invalidateQueries({ queryKey: ['pending-transfer-requests'] });
      queryClient.invalidateQueries({ queryKey: ['pending-transfer-count'] });
    }
    setProcessingId(null);
  };

  const handleReject = async (id: string) => {
    setProcessingId(id);
    const success = await rejectTransferRequest(id, user?.email || '');
    if (success) {
      queryClient.invalidateQueries({ queryKey: ['pending-transfer-requests'] });
      queryClient.invalidateQueries({ queryKey: ['pending-transfer-count'] });
    }
    setProcessingId(null);
  };

  return (
    <Card>
      <CardHeader className="px-3 py-3 sm:px-6 sm:py-4 pb-2">
        <CardTitle className="text-sm sm:text-base flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4" />
          Stock Transfers
          <Badge variant="secondary" className="text-xs">{requests.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3 pb-3 sm:px-6 sm:pb-6">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map(i => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map(req => (
              <ApprovalRow key={req.id} type="Stock transfer"
                title={<span className="font-medium">{req.product_name}{req.size_variant ? ` (${req.size_variant})` : ''}</span>}
                request={<>Move {req.quantity} from {req.from_branch_name} to {req.to_branch_name}{req.reason ? ` — ${req.reason}` : ''}</>}
                meta={<>by {req.requested_by} · {formatDate(new Date(req.created_at))}</>}
                busy={processingId === req.id}
                onApprove={() => handleApprove(req.id)} onReject={() => handleReject(req.id)} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default StockTransferApprovals;
