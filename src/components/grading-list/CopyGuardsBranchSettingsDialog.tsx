import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { copyGuardsProductBranchSettings } from '@/services/guardsPurchaseService';
import {
  copySettingsSummary,
  priceCurrencyMismatches,
  type CopyBranchOption,
} from '@/utils/guardsBranchCopy';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceBranch: CopyBranchOption | null;
  destinations: CopyBranchOption[];
  actor?: string | null | undefined;
  onCopied: () => void;
}

const CopyGuardsBranchSettingsDialog: React.FC<Props> = ({
  open, onOpenChange, sourceBranch, destinations, actor, onCopied,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copyAvailability, setCopyAvailability] = useState(true);
  const [copyPrices, setCopyPrices] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [copying, setCopying] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIds([]);
      setCopyAvailability(true);
      setCopyPrices(true);
      setConfirming(false);
      setCopying(false);
    }
  }, [open, sourceBranch?.id]);

  const selectableIds = useMemo(
    () => destinations
      .filter((d) => !copyPrices || !sourceBranch || d.currency === sourceBranch.currency)
      .map((d) => d.id),
    [destinations, copyPrices, sourceBranch],
  );

  const mismatched = useMemo(
    () => priceCurrencyMismatches(sourceBranch, destinations, selectedIds, copyPrices),
    [sourceBranch, destinations, selectedIds, copyPrices],
  );

  const selectedBranches = useMemo(
    () => destinations.filter((d) => selectedIds.includes(d.id)),
    [destinations, selectedIds],
  );

  const summary = copySettingsSummary(copyAvailability, copyPrices);
  const allEligibleSelected = selectableIds.length > 0 && selectableIds.every((id) => selectedIds.includes(id));
  const canContinue = !!sourceBranch && selectedIds.length > 0 && !!summary && mismatched.length === 0;

  const toggleBranch = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    setSelectedIds(allEligibleSelected ? [] : selectableIds);
  };

  const handleConfirm = async () => {
    if (!sourceBranch || !canContinue || copying) return;
    setCopying(true);
    try {
      const res = await copyGuardsProductBranchSettings(
        sourceBranch.id,
        selectedIds,
        copyAvailability,
        copyPrices,
        actor,
      );
      const count = res.branches_updated;
      if (count === 0) throw new Error('No saved products were available to copy. Refresh the settings and try again.');
      toast.success(`Copied ${summary.toLowerCase()} to ${count} ${count === 1 ? 'branch' : 'branches'}`);
      onCopied();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || 'Could not copy branch settings');
    } finally {
      setCopying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!copying) onOpenChange(next); }}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {confirming ? 'Confirm copy settings' : 'Copy to other branch'}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {sourceBranch ? (
              <>Source branch: <span className="font-medium text-foreground">{sourceBranch.name}</span> ({sourceBranch.currency})</>
            ) : 'Select a source branch first.'}
          </DialogDescription>
        </DialogHeader>

        {!confirming ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium">What to copy</p>
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <Checkbox checked={copyAvailability} onCheckedChange={(v) => setCopyAvailability(v === true)} />
                <span>
                  <span className="font-medium">Availability</span>
                  <span className="block text-[11px] text-muted-foreground">Enabled and disabled products and packages</span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <Checkbox checked={copyPrices} onCheckedChange={(v) => setCopyPrices(v === true)} />
                <span>
                  <span className="font-medium">Prices</span>
                  <span className="block text-[11px] text-muted-foreground">Saved price overrides (blank uses destination default)</span>
                </span>
              </label>
              {!summary && (
                <p className="text-[11px] text-destructive">Choose at least one setting to copy.</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium">Destination branches</p>
                <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[11px]"
                  onClick={toggleAll} disabled={selectableIds.length === 0}>
                  {allEligibleSelected ? 'Clear all' : 'Select all eligible'}
                </Button>
              </div>
              <div className="border rounded-md divide-y max-h-52 overflow-y-auto">
                {destinations.map((b) => {
                  const checked = selectedIds.includes(b.id);
                  const diffCurrency = !!sourceBranch && b.currency !== sourceBranch.currency;
                  return (
                    <label key={b.id} className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs cursor-pointer hover:bg-muted/40">
                      <span className="flex items-center gap-2 min-w-0">
                        <Checkbox checked={checked} onCheckedChange={() => toggleBranch(b.id)} />
                        <span className="truncate">{b.name}</span>
                      </span>
                      {diffCurrency && (
                        <Badge variant="outline" className="text-[10px] shrink-0">{b.currency}</Badge>
                      )}
                    </label>
                  );
                })}
              </div>
              {mismatched.length > 0 && (
                <p className="text-[11px] text-destructive">
                  Cannot copy prices to {mismatched.map((b) => `${b.name} (${b.currency})`).join(', ')}. Uncheck Prices to copy availability only, or deselect those branches.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="rounded-md border bg-muted/30 p-3 space-y-1.5">
              <p><span className="text-muted-foreground">Settings:</span> <span className="font-medium">{summary}</span></p>
              <p><span className="text-muted-foreground">Destinations ({selectedBranches.length}):</span>{' '}
                <span className="font-medium">{selectedBranches.map((b) => b.name).join(', ')}</span>
              </p>
            </div>
            <p className="text-muted-foreground">
              These settings will replace the selected branches’ current values for {sourceBranch?.name}’s products and packages.
              {!copyAvailability || !copyPrices ? ' Unselected fields stay unchanged.' : ''} Destination-only items, age/belt limits, stock, orders and invoices are not changed.
            </p>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          {!confirming ? (
            <>
              <Button type="button" variant="outline" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="button" className="h-8 text-xs" disabled={!canContinue} onClick={() => setConfirming(true)}>
                Continue
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" className="h-8 text-xs" disabled={copying} onClick={() => setConfirming(false)}>
                Back
              </Button>
              <Button type="button" className="h-8 text-xs" disabled={copying} onClick={handleConfirm}>
                {copying ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                {copying ? 'Copying…' : 'Confirm copy'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CopyGuardsBranchSettingsDialog;