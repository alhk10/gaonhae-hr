/** Read-only details of a student merge request: records, chosen values, what will be combined, warnings. */
import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { formatDate } from '@/utils/dateFormat';
import { MERGE_FIELDS, mergeCountSummary } from '@/utils/studentMergeFields';

const nameOf = (s: any) => `${s?.first_name || ''} ${s?.last_name || ''}`.trim().toUpperCase();
const show = (key: string, v: any) => (key === 'date_of_birth' && v ? formatDate(v) : String(v ?? '—'));

export const MergeResultSummary = (result: any): string => {
  const moved = mergeCountSummary(result);
  const flags: string[] = Array.isArray(result?.flags) ? result.flags : [];
  return [moved.length ? `Moved ${moved.join(', ')}.` : 'No linked records needed moving.', ...flags].join(' ');
};

const MergeRequestDetails: React.FC<{ snapshot: any; keepId: string }> = ({ snapshot, keepId }) => {
  const snap = snapshot || {};
  const students: any[] = Array.isArray(snap.students) ? snap.students : [];
  const overrides: Record<string, any> = snap.overrides || {};
  const preview = snap.preview || {};
  const counts = mergeCountSummary(preview.counts);
  const overlaps: any[] = preview.overlaps || [];
  const warnings: any[] = preview.warnings || [];
  const chosen = MERGE_FIELDS.filter((f) => f.key in overrides);
  return (
    <div className="space-y-1 text-[11px]">
      {students.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full">
            <tbody>
              {students.map((s) => (
                <tr key={s.student_id} className="border-b last:border-0 align-top">
                  <td className="py-0.5 pr-2 whitespace-nowrap font-medium">{s.student_id === keepId ? 'Keep' : 'Remove'}</td>
                  <td className="py-0.5 pr-2 whitespace-nowrap">{nameOf(s)} <span className="text-muted-foreground">{s.student_number || ''}</span></td>
                  <td className="py-0.5 pr-2 whitespace-nowrap">{s.date_of_birth ? formatDate(s.date_of_birth) : '—'}</td>
                  <td className="py-0.5 pr-2 whitespace-nowrap">{s.current_belt || '—'}</td>
                  <td className="py-0.5 pr-2 whitespace-nowrap">{s.branch_id || '—'}</td>
                  <td className="py-0.5 pr-2 break-all text-muted-foreground">{[s.phone, s.email].filter(Boolean).join(' · ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {chosen.length > 0 && (
        <p><span className="text-muted-foreground">Chosen details </span>
          {chosen.map((f) => <span key={f.key} className="mr-2 rounded bg-primary/10 px-1 font-medium">{f.label}: {show(f.key, overrides[f.key])}</span>)}
        </p>
      )}
      {snap.source && <p className="text-muted-foreground">{snap.source === 'manual' ? 'Picked by hand' : 'Found by scan'}</p>}
      {counts.length > 0 && <p><span className="text-muted-foreground">Will be combined </span>{counts.join(', ')}</p>}
      {overlaps.map((o, i) => <p key={`o${i}`} className="text-amber-700">{o.text}</p>)}
      {warnings.map((w, i) => (
        <p key={`w${i}`} className="flex items-start gap-1 text-destructive"><AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />{w.text}</p>
      ))}
    </div>
  );
};

export default MergeRequestDetails;
