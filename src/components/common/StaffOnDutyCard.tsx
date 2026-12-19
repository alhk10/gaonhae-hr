import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate, toISODate } from '@/utils/dateFormat';

interface Row { id: string; employee_name: string; branch_id: string; branch_name: string; status: string; check_in: string | null; check_out: string | null }

const hm = (t: string | null) => (t ? t.slice(0, 5) : '—');

/** Booked staff per day with clock times. Branch passwords see their branch; all-branch password sees all. */
const StaffOnDutyCard: React.FC<{ branchId?: string | null | undefined }> = ({ branchId }) => {
  const [day, setDay] = React.useState(() => new Date());
  const [filter, setFilter] = React.useState('all');
  const iso = toISODate(day);
  const { data, isError } = useQuery({
    queryKey: ['access-staff-on-duty', iso],
    retry: false,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('access_staff_on_duty', { p_password: sessionStorage.getItem('access_pw_v1') || '', p_date: iso });
      if (error) throw error;
      return (data || []) as Row[];
    },
  });
  if (isError) return null;
  const all = (data || []).filter((r) => !branchId || r.branch_id === branchId);
  const branches = Array.from(new Map(all.map((r) => [r.branch_id, r.branch_name])).entries());
  const rows = filter === 'all' ? all : all.filter((r) => r.branch_id === filter);
  const shift = (n: number) => setDay((d) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; });

  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-base flex flex-wrap items-center gap-2">
          Staff on duty
          <div className="flex items-center gap-1 text-sm font-normal">
            <Button size="icon" variant="outline" className="h-7 w-7" aria-label="Previous day" onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="min-w-[90px] text-center">{formatDate(day)}</span>
            <Button size="icon" variant="outline" className="h-7 w-7" aria-label="Next day" onClick={() => shift(1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          {!branchId && branches.length > 1 && (
            <select className="h-7 rounded-md border bg-background px-2 text-xs font-normal" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Branch filter">
              <option value="all">All branches</option>
              {branches.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No staff booked for this day.</p>}
        {rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm">
            <div className="min-w-0">
              <div className="font-medium break-words">{r.employee_name}</div>
              <div className="text-xs text-muted-foreground">{r.branch_name}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline" className={r.status === 'approved' ? 'bg-green-100 text-green-800 border-green-200' : 'bg-amber-100 text-amber-800 border-amber-200'}>
                {r.status === 'approved' ? 'Approved' : 'Booked'}
              </Badge>
              {r.check_in && !r.check_out && <Badge className="bg-blue-600">Clocked in</Badge>}
              <span>In {hm(r.check_in)}</span>
              <span>Out {hm(r.check_out)}</span>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

export default StaffOnDutyCard;
