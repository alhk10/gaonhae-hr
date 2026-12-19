import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { coverageRange, defaultStartWeek, formatCoverage, type StripWeek } from '@/utils/coverageWeeks';
import { overlaySplitCoverage, type SplitCoverageLine } from '@/utils/splitClassTerm';

interface Props {
  studentId?: string | null | undefined;
  termId?: string | null | undefined;
  /** Number of weeks this line pays for. */
  weeks: number;
  /** Chosen first-week start date (yyyy-mm-dd); null = next unpaid weeks. */
  value?: string | null | undefined;
  onChange?: ((startIso: string) => void) | undefined;
  excludeInvoiceId?: string | null | undefined;
  /** Show even for a full-term line. */
  always?: boolean | undefined;
  label?: string | undefined;
  /** Other class lines on the invoice currently being built or edited. */
  splitLines?: SplitCoverageLine[] | undefined;
  splitLineId?: string | undefined;
}

/** Term weeks with paid (grey), on another open invoice (amber) and this payment (highlighted). */
export default function TermWeekStrip({ studentId, termId, weeks, value, onChange, excludeInvoiceId, always, label = 'Paying for', splitLines = [], splitLineId }: Props) {
  const { data = [] } = useQuery({
    queryKey: ['term-week-strip', studentId, termId, excludeInvoiceId || null],
    enabled: !!studentId && !!termId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('term_week_strip', { p_student_id: studentId, p_term_id: termId, p_exclude_invoice: excludeInvoiceId || null });
      if (error) throw error;
      return (data || []) as StripWeek[];
    },
  });
  const displayWeeks = useMemo(
    () => overlaySplitCoverage(data, splitLines.filter((line) => line.id !== splitLineId)),
    [data, splitLines, splitLineId],
  );
  const startWk = useMemo(() => {
    if (value) return displayWeeks.find((w) => w.wend >= value)?.wk ?? null;
    return defaultStartWeek(displayWeeks);
  }, [displayWeeks, value]);
  const range = coverageRange(displayWeeks, startWk, weeks);
  if (!displayWeeks.length || (!always && weeks >= displayWeeks.length)) return null;
  return (
    <div className="space-y-1" data-row-control>
      <div className="flex flex-wrap gap-1">
        {displayWeeks.map((w) => {
          const sel = !!range && w.wk >= range.from && w.wk <= range.to;
          return (
            <button
              key={w.wk}
              type="button"
              disabled={!onChange}
              onClick={() => onChange?.(w.wstart)}
              title={`Week ${w.wk}: ${formatCoverage(w.wstart, w.wend)}${w.paid ? ' · paid' : w.booked ? ' · already on an invoice' : ''}`}
              className={cn(
                'rounded border px-1.5 py-0.5 text-[10px] leading-tight min-w-[2.25rem] text-center',
                sel ? 'bg-primary text-primary-foreground border-primary' :
                w.paid ? 'bg-muted text-muted-foreground line-through' :
                w.booked ? 'border-amber-400 text-amber-700' : 'bg-background',
                onChange && 'hover:border-primary',
              )}
            >
              Wk {w.wk}
              <span className="block opacity-80">{w.wstart.slice(8, 10)}/{w.wstart.slice(5, 7)}</span>
            </button>
          );
        })}
      </div>
      {range && <p className="text-[11px] font-medium">{label}: {formatCoverage(range.start, range.end)}</p>}
      <p className="text-[10px] text-muted-foreground">Grey = already paid{displayWeeks.some((w) => w.booked) ? ' · amber = already on an invoice' : ''}{onChange ? ' · tap a week to change the start' : ''}</p>
    </div>
  );
}
