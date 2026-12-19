import CollectionSignature from '@/components/grading-list/CollectionSignature';
/**
 * Public guards purchase list (no auth, password gated).
 * Mounted at /guardspurchase-list.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Lock, CheckCircle, XCircle, Trash2, Settings, Undo2, Upload } from 'lucide-react';
import GuardsProductSettingsDialog from '@/components/grading-list/GuardsProductSettingsDialog';
import LimitedEditionSettingsDialog from '@/components/grading-list/LimitedEditionSettingsDialog';
import { Sparkles } from 'lucide-react';
import RefundAsCreditDialog from '@/components/sales/RefundAsCreditDialog';
import StudentProfileDialog from '@/components/grading-list/StudentProfileDialog';
import StudentNameButton from '@/components/grading-list/StudentNameButton';
import InvoiceNumberButton from '@/components/grading-list/InvoiceNumberButton';
import InvoiceDetailDialog from '@/components/grading-list/InvoiceDetailDialog';
import SubmissionFlagBadges, { useSubmissionFlags } from '@/components/grading-list/SubmissionFlagBadges';
import StatusBadge from '@/components/grading-list/StatusBadge';
import { toast } from 'sonner';
import { formatDate, formatDateTime } from '@/utils/dateFormat';
import { SignedImage } from '@/components/common/SignedMedia';
import { useBranches } from '@/hooks/useBranches';
import { useAuth } from '@/contexts/AuthContext';
import {
  listGuardsPurchases,
  
  setGuardsStatus,
  setGuardsVariantSelections,
  setGuardsCollected,
  getComponentsForCart,
  isVariantSelectionComplete,
  type GuardsPurchaseRow,
  type VariantSelectionsMap,
  adminReplaceGuardsProof,
  invoiceVariantLines,
} from '@/services/guardsPurchaseService';
import { orderAwaitingPayment, orderNeedsVerification } from '@/utils/guardsOrderPayment';
import GuardsCollectDialog from '@/components/grading-list/GuardsCollectDialog';
import GuardsInvoiceVariantDialog from '@/components/grading-list/GuardsInvoiceVariantDialog';
import { collectionItems, collectionProgress } from '@/utils/guardsCollectionItems';
import { guardsCollectionStartStep } from '@/utils/guardsCollectionFlow';

const PASSWORDS = ['Hp97533488', 'Hp96706488', 'Hp89234866', 'Hp84944041', 'Hp84128821', 'Hp88769491'];
const SS_KEY = 'guards_list_unlocked_v1';

interface PublicGuardsPurchaseListProps {
  embedded?: boolean | undefined;
  canDelete?: boolean | undefined;
  /** Branch NAME to preselect (resolved to branch id internally). 'all' clears. */
  initialBranchName?: string | undefined;
  /** When set, the branch is fixed and the selector is disabled */
  lockedBranchId?: string | undefined;
  /** 'no' = uncollected only, 'yes' = collected only */
  initialCollectedFilter?: string | undefined;
  initialStatusFilter?: string | undefined;
  /** Bump to re-apply the initial filters above */
  drillNonce?: number | undefined;
  onRequestDelete?: ((id: string, studentName: string) => void) | undefined;
}

const PublicGuardsPurchaseList: React.FC<PublicGuardsPurchaseListProps> = ({ embedded = false, canDelete: canDeleteProp, initialBranchName, lockedBranchId, initialCollectedFilter, initialStatusFilter, drillNonce, onRequestDelete }) => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { branches } = useBranches();
  const [unlocked, setUnlocked] = useState<boolean>(() => embedded || sessionStorage.getItem(SS_KEY) === '1');
  const [pwInput, setPwInput] = useState('');
  const [productSettingsOpen, setProductSettingsOpen] = useState(false);
  const [limitedOpen, setLimitedOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>(lockedBranchId || 'all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [collectedFilter, setCollectedFilter] = useState<string>('all');
  useEffect(() => {
    if (lockedBranchId) {
      setBranchFilter(lockedBranchId);
      if (initialCollectedFilter) setCollectedFilter(initialCollectedFilter);
      if (initialStatusFilter) setStatusFilter(initialStatusFilter);
      return;
    }
    if (!initialBranchName) return;
    if (initialBranchName === 'all') {
      setBranchFilter('all');
    } else {
      const match = branches.find((b) => b.name === initialBranchName);
      if (match) setBranchFilter(match.id);
    }
    if (initialCollectedFilter) setCollectedFilter(initialCollectedFilter);
    if (initialStatusFilter) setStatusFilter(initialStatusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBranchName, lockedBranchId, initialCollectedFilter, initialStatusFilter, drillNonce, branches]);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxCtx, setLightboxCtx] = useState<{ id: string; branchId: string | null } | null>(null);
  const [lightboxReuploadBusy, setLightboxReuploadBusy] = useState(false);
  const [refundInvoiceId, setRefundInvoiceId] = useState<string | null>(null);
  const [detailsRow, setDetailsRow] = useState<GuardsPurchaseRow | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [invoiceView, setInvoiceView] = useState<{ id: string; number?: string | null | undefined } | null>(null);
  const canDelete = canDeleteProp ?? false;
  const { data: guardFlags } = useSubmissionFlags('guards');

  // Auto-lock after 15 minutes of inactivity (standalone only)
  React.useEffect(() => {
    if (embedded || !unlocked) return;
    const TIMEOUT_MS = 15 * 60 * 1000;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        sessionStorage.removeItem(SS_KEY);
        sessionStorage.removeItem('guards_list_unlock_level_v1');
        setUnlocked(false);
        toast.info('Auto-locked after 15 minutes of inactivity');
      }, TIMEOUT_MS);
    };
    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'touchstart', 'click', 'scroll'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [embedded, unlocked]);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['guards-purchases'],
    queryFn: listGuardsPurchases,
    enabled: unlocked,
    staleTime: 30 * 1000,
  });


  const tryUnlock = () => {
    if (PASSWORDS.includes(pwInput)) {
      sessionStorage.setItem('access_pw_v1', pwInput);
      sessionStorage.setItem(SS_KEY, '1');
      setUnlocked(true);
      setPwInput('');
    } else {
      toast.error('Incorrect password');
    }
  };

  const branchMap = useMemo(() => new Map(branches.map(b => [b.id, b.name])), [branches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => {
      if (branchFilter !== 'all' && r.branch_id !== branchFilter) return false;
      if (statusFilter !== 'all' && r.sale_status !== statusFilter) return false;
      if (collectedFilter === 'yes' && !r.collected) return false;
      if (collectedFilter === 'no' && r.collected) return false;
      if (typeFilter !== 'all') {
        const le = ((r.items || []) as any[]).some((it) => String(it?.key || '').startsWith('le:'));
        if ((typeFilter === 'limited') !== le) return false;
      }
      if (q) {
        const hay = `${r.first_name} ${r.last_name} ${r.email || ''} ${r.phone || ''} ${r.reference_number || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, branchFilter, statusFilter, collectedFilter, typeFilter, search]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['guards-purchases'] });

  const handleVerify = async (r: GuardsPurchaseRow) => {
    setBusyId(r.id);
    try {
      await setGuardsStatus(r.id, 'verified');
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (r: GuardsPurchaseRow) => {
    if (!confirm('Reject this order?')) return;
    setBusyId(r.id);
    try {
      await setGuardsStatus(r.id, 'rejected');
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const [collectRow, setCollectRow] = useState<GuardsPurchaseRow | null>(null);
  const [variantRow, setVariantRow] = useState<GuardsPurchaseRow | null>(null);
  const [collectAfterVariant, setCollectAfterVariant] = useState(false);

  const openVariants = (row: GuardsPurchaseRow, continueToCollection = false) => {
    setCollectAfterVariant(continueToCollection);
    setVariantRow(row);
  };

  const startCollection = (row: GuardsPurchaseRow) => {
    const step = guardsCollectionStartStep({
      saleStatus: row.sale_status,
      items: (row.items || []) as any[],
      gender: row.gender,
      selections: row.variant_selections,
    });
    if (step === 'variants') openVariants(row, true);
    else if (step === 'collect') setCollectRow(row);
  };

  const handleCollectedToggle = async (r: GuardsPurchaseRow, v: boolean) => {
    if (v) { startCollection(r); return; }
    if (!confirm('Mark this order as not collected? The collection date and signature will be cleared.')) return;
    setBusyId(r.id);
    try {
      const saved = await setGuardsCollected(r.id, v, user?.email || 'staff');
      qc.setQueryData<GuardsPurchaseRow[]>(['guards-purchases'], old => old?.map(row => row.id === r.id ? { ...row, ...saved } : row));
      refresh();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };

  if (!unlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="max-w-sm w-full">
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Lock className="h-4 w-4" /> Restricted</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Label>Password</Label>
            <Input type="password" value={pwInput} onChange={e => setPwInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && tryUnlock()} />
            <Button onClick={tryUnlock} className="w-full">Unlock</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 p-3">
      <div className="max-w-6xl mx-auto space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h1 className="text-lg font-semibold">Uniforms and Guards Purchase List</h1>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setLimitedOpen(true)}>
              <Sparkles className="h-3.5 w-3.5 mr-1" /> Limited Edition
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setProductSettingsOpen(true)}>
              <Settings className="h-3.5 w-3.5 mr-1" /> Settings
            </Button>
          </div>
        </div>

        <GuardsProductSettingsDialog open={productSettingsOpen} onOpenChange={setProductSettingsOpen} />
        <LimitedEditionSettingsDialog open={limitedOpen} onOpenChange={setLimitedOpen} />


        <Card>
          <CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <Select value={branchFilter} onValueChange={setBranchFilter} disabled={!!lockedBranchId}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Branch" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Branches</SelectItem>
                {branches.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="pending_verification">Pending verification</SelectItem>
                <SelectItem value="verified">Paid &amp; Verified</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <Select value={collectedFilter} onValueChange={setCollectedFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Collection" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Collection</SelectItem>
                <SelectItem value="yes">Collected</SelectItem>
                <SelectItem value="no">Not Collected</SelectItem>
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Items</SelectItem>
                <SelectItem value="limited">Limited Edition</SelectItem>
                <SelectItem value="regular">Uniforms &amp; Guards</SelectItem>
              </SelectContent>
            </Select>
            <Input className="h-8 text-xs" placeholder="Search name / phone / email / ref" value={search} onChange={e => setSearch(e.target.value)} />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="access-list-shell p-0 overflow-x-auto">
            {isLoading ? (
              <div className="p-6 text-center text-sm text-muted-foreground">Loading…</div>
            ) : (
              <Table className="access-list-table">
                <TableHeader>
                  <TableRow className="[&_th]:h-8 [&_th]:px-2 [&_th]:text-[11px]">
                    <TableHead>Branch</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Belt</TableHead>
                    <TableHead>Package</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Proof</TableHead>
                    <TableHead>Variants</TableHead>
                    <TableHead>Collected</TableHead>
                    <TableHead>Refund</TableHead>
                    <TableHead>Actions</TableHead>
                    {canDelete && onRequestDelete && <TableHead>Delete</TableHead>}
                  </TableRow>
                </TableHeader>

                <TableBody className="[&_td]:px-2 [&_td]:py-1.5 [&_td]:text-xs">
                  {filtered.map(r => {
                    const items = (r.items || []) as any[];
                    const components = getComponentsForCart(items, r.gender);
                    const selections = (r.variant_selections || {}) as VariantSelectionsMap;
                    const variantsComplete = isVariantSelectionComplete(items, r.gender, selections);
                    const collectionBlocked = guardsCollectionStartStep({
                      saleStatus: r.sale_status,
                      items,
                      gender: r.gender,
                      selections,
                    }) === 'blocked';

                    const updateSelection = async (productId: string, patch: { size?: string | undefined; color?: string | undefined; gender?: 'male' | 'female' | undefined }) => {
                      const next: VariantSelectionsMap = {
                        ...selections,
                        [productId]: { ...selections[productId], ...patch },
                      };
                      setBusyId(r.id);
                      try {
                        await setGuardsVariantSelections(r.id, next);
                        refresh();
                      } catch (e: any) {
                        toast.error(e.message || 'Failed to save selection');
                      } finally {
                        setBusyId(null);
                      }
                    };

                    return (
                      <TableRow
                        key={r.id}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => setDetailsRow(r)}
                      >
                        <TableCell data-label="Branch" data-field="branch" className="whitespace-nowrap">{branchMap.get(r.branch_id || '') || '—'}</TableCell>
                        <TableCell data-label="Student" data-field="student">
                          <StudentNameButton
                            name={`${r.first_name || ''} ${r.last_name || ''}`.trim()}
                            studentId={r.matched_student_id}
                            onOpen={setProfileId}
                            className="font-medium"
                          />
                          {r.notes === 'Ordered via /hello' && <span className="ml-1 rounded bg-secondary px-1 text-[9px] text-secondary-foreground">Hello</span>}
                          <SubmissionFlagBadges flag={guardFlags?.[r.id]} />
                          {r.invoice_id && (
                            <div className="text-[10px]">
                              <InvoiceNumberButton
                                invoiceId={r.invoice_id}
                                invoiceNumber={r.invoice_number}
                                onOpen={(id, num) => setInvoiceView({ id, number: num })}
                              />
                            </div>
                          )}
                        </TableCell>
                        <TableCell data-label="Belt" data-field="belt" className="text-muted-foreground whitespace-nowrap">
                          {r.current_belt || '—'}
                        </TableCell>
                        <TableCell data-label="Package" data-field="details">
                          {items.map((it, i) => (
                            <div key={i} className="leading-tight">{it.qty}× {it.label}</div>
                          ))}
                        </TableCell>
                        <TableCell data-label="Status" data-field="status">
                          <StatusBadge status={r.invoice_status || r.sale_status} className="text-[10px]" />
                        </TableCell>
                        <TableCell data-label="Amount" data-field="amount" className="whitespace-nowrap text-right">
                          ${Number(r.total).toFixed(2)}
                        </TableCell>
                        <TableCell data-label="Proof" data-field="proof" onClick={(e) => e.stopPropagation()}>
                          {r.proof_url ? (
                            <button
                              type="button"
                              onClick={() => { setLightboxUrl(r.proof_url); setLightboxCtx({ id: r.id, branchId: r.branch_id }); }}
                              className="block h-10 w-10 rounded border overflow-hidden hover:opacity-80"
                              title="View proof"
                            >
                              <SignedImage src={r.proof_url} alt="proof" className="h-full w-full object-cover" />
                            </button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell data-label="Variants" data-field="variants" onClick={(e) => e.stopPropagation()}>
                          {invoiceVariantLines(items).length > 0 ? (
                            <div className="space-y-0.5 min-w-[150px]">
                              {invoiceVariantLines(items).map((l) => (
                                <div key={l.itemId} className="text-[10px]">
                                  <span className="text-muted-foreground">{l.name}</span>
                                  {' · '}
                                  {l.size || l.design
                                    ? <span className="font-medium">{[l.design, l.size].filter(Boolean).join(' / ')}</span>
                                    : <span className="text-amber-700">missing</span>}
                                </div>
                              ))}
                              <Button size="sm" variant="outline" className="h-6 text-[10px] px-2"
                                onClick={() => openVariants(r)}>
                                {variantsComplete ? 'Edit variant' : 'Add variant'}
                              </Button>
                            </div>
                          ) : components.length === 0 ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <div className="space-y-1 min-w-[180px]">
                              {components.map((c) => {
                                const sel = selections[c.product_id] || {};
                                return (
                                  <div key={c.product_id} className="flex items-center gap-1">
                                    <span className="text-[10px] text-muted-foreground w-[88px] truncate" title={c.name}>{c.name}</span>
                                    {c.genderChoice && (
                                      <Select
                                        value={sel.gender || ''}
                                        onValueChange={(v) => updateSelection(c.product_id, { gender: v as 'male' | 'female' } as any)}
                                      >
                                        <SelectTrigger className="h-6 text-[10px] px-1 w-[72px]"><SelectValue placeholder="M/F" /></SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="male" className="text-xs">Male</SelectItem>
                                          <SelectItem value="female" className="text-xs">Female</SelectItem>
                                        </SelectContent>
                                      </Select>
                                    )}
                                    <Select
                                      value={sel.size || ''}
                                      onValueChange={(v) => updateSelection(c.product_id, { size: v })}
                                    >
                                      <SelectTrigger className="h-6 text-[10px] px-1 w-[68px]"><SelectValue placeholder="Size" /></SelectTrigger>
                                      <SelectContent>
                                        {c.sizes.map(s => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}
                                      </SelectContent>
                                    </Select>
                                    {c.colors.length > 0 && (
                                      <Select
                                        value={sel.color || ''}
                                        onValueChange={(v) => updateSelection(c.product_id, { color: v })}
                                      >
                                        <SelectTrigger className="h-6 text-[10px] px-1 w-[64px]"><SelectValue placeholder="Color" /></SelectTrigger>
                                        <SelectContent>
                                          {c.colors.map(co => <SelectItem key={co} value={co} className="text-xs">{co}</SelectItem>)}
                                        </SelectContent>
                                      </Select>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </TableCell>
                        <TableCell data-label="Collected" data-field="collected" onClick={(e) => e.stopPropagation()}>
                          <div className={`flex items-center gap-1.5 ${collectionBlocked ? 'opacity-40' : ''}`}>
                            <Checkbox
                              checked={r.collected}
                              onCheckedChange={(v) => handleCollectedToggle(r, v === true)}
                              disabled={busyId === r.id || collectionBlocked}
                              title={!collectionBlocked && !variantsComplete ? 'Select required variants before collection' : undefined}
                            />
                            {r.collected_at && <span className="text-[10px] text-muted-foreground">{formatDate(r.collected_at)}</span>}
                            {r.collected && r.has_signature && <CollectionSignature orderId={r.id} />}
                          </div>
                          {collectionProgress(r).collected > 0 && !r.collected && <div className="text-[10px] font-medium">Collected {collectionProgress(r).collected} of {collectionProgress(r).total}</div>}
                          {collectionItems(r).filter(line => line.collected).map(line => <div key={line.key} className="text-[10px] text-muted-foreground">{line.name} — Collected {formatDate(line.collectedAt)}</div>)}
                          {(collectionBlocked || !variantsComplete) && (
                            <div className="text-[9px] text-muted-foreground mt-0.5">
                              {collectionBlocked && !variantsComplete
                                ? 'Verify and select variants first'
                                : collectionBlocked
                                  ? 'Verify first'
                                  : 'Select variants when collecting'}
                            </div>
                          )}
                        </TableCell>
                        <TableCell data-label="Refund" data-field="actions" onClick={(e) => e.stopPropagation()}>
                          {r.invoice_id ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-[10px] text-orange-600"
                              onClick={() => setRefundInvoiceId(r.invoice_id)}
                              title="Refund as credit"
                            >
                              <Undo2 className="h-3 w-3 mr-1" />Refund
                            </Button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell data-label="Actions" data-field="actions" onClick={(e) => e.stopPropagation()}>
                          {orderAwaitingPayment(r) && (
                            <span className="text-[10px] text-amber-700 whitespace-nowrap" title="No payment has been received for this invoice">Awaiting payment</span>
                          )}
                          {orderNeedsVerification(r) && (
                            <div className="flex gap-1">
                              <Button size="sm" variant="outline" className="h-6 w-6 p-0" onClick={() => handleVerify(r)} disabled={busyId === r.id}>
                                <CheckCircle className="h-3 w-3" />
                              </Button>
                              <Button size="sm" variant="outline" className="h-6 w-6 p-0 text-red-600" onClick={() => handleReject(r)} disabled={busyId === r.id}>
                                <XCircle className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                        {canDelete && onRequestDelete && (
                          <TableCell data-label="Actions" data-field="actions" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-red-600 hover:text-red-700"
                              onClick={() => onRequestDelete(r.id, `${r.first_name} ${r.last_name}`.trim())}
                              title="Delete row"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    );

                  })}
                  {filtered.length === 0 && (
                    <TableRow><TableCell colSpan={canDelete && onRequestDelete ? 10 : 9} className="text-center text-sm text-muted-foreground py-6">No purchases found</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <RefundAsCreditDialog
        publicMode
        invoiceId={refundInvoiceId}
        open={!!refundInvoiceId}
        onOpenChange={(o) => { if (!o) setRefundInvoiceId(null); }}
        onRefunded={() => refresh()}
      />

      {/* Details dialog */}
      <Dialog open={!!detailsRow} onOpenChange={(o) => !o && setDetailsRow(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">Purchase Details</DialogTitle>
          </DialogHeader>
          {detailsRow && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                <div><span className="text-muted-foreground">Submitted:</span> {formatDateTime(detailsRow.created_at)}</div>
                <div><span className="text-muted-foreground">Reference:</span> <span className="font-mono">{detailsRow.reference_number || '—'}</span></div>
                <div><span className="text-muted-foreground">Branch:</span> {branchMap.get(detailsRow.branch_id || '') || '—'}</div>
                <div><span className="text-muted-foreground">Status:</span> {detailsRow.sale_status.replace(/_/g, ' ')}</div>
              </div>

              <div className="border-t pt-2">
                <div className="font-medium mb-1">Buyer</div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <div><span className="text-muted-foreground">Name:</span> {detailsRow.first_name} {detailsRow.last_name}</div>
                  <div><span className="text-muted-foreground">DOB:</span> {detailsRow.date_of_birth ? formatDate(detailsRow.date_of_birth) : '—'}</div>
                  <div><span className="text-muted-foreground">Gender:</span> {detailsRow.gender || '—'}</div>
                  <div><span className="text-muted-foreground">Belt:</span> {detailsRow.current_belt || '—'}</div>
                  <div><span className="text-muted-foreground">Email:</span> {detailsRow.email || '—'}</div>
                  <div><span className="text-muted-foreground">Phone:</span> {detailsRow.phone || '—'}</div>
                </div>
              </div>

              <div className="border-t pt-2">
                <div className="font-medium mb-1">Items</div>
                <div className="space-y-0.5">
                  {((detailsRow.items || []) as any[]).map((it, i) => (
                    <div key={i} className="flex justify-between">
                      <span>{it.qty}× {it.label}</span>
                      {it.unit_price != null && <span>${(Number(it.unit_price) * Number(it.qty || 1)).toFixed(2)}</span>}
                    </div>
                  ))}
                </div>
                <div className="border-t mt-1.5 pt-1.5 flex justify-between font-medium">
                  <span>Total</span>
                  <span>${Number(detailsRow.total).toFixed(2)}</span>
                </div>
                {Number(detailsRow.gst_amount) > 0 && (
                  <div className="text-[10px] text-muted-foreground text-right">incl. ${Number(detailsRow.gst_amount).toFixed(2)} GST</div>
                )}
              </div>

              <div className="border-t pt-2">
                <div className="font-medium mb-1">Payment</div>
                <div><span className="text-muted-foreground">Method:</span> {detailsRow.payment_method}</div>
                {detailsRow.proof_url && (
                  <button
                    type="button"
                    onClick={() => { setLightboxUrl(detailsRow.proof_url); setLightboxCtx({ id: detailsRow.id, branchId: detailsRow.branch_id }); }}
                    className="mt-1.5 block h-24 w-24 rounded border overflow-hidden hover:opacity-80"
                  >
                    <SignedImage src={detailsRow.proof_url} alt="proof" className="h-full w-full object-cover" />
                  </button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Proof lightbox */}
      <Dialog open={!!lightboxUrl} onOpenChange={(o) => { if (!o) { setLightboxUrl(null); setLightboxCtx(null); } }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
            <DialogTitle>Proof of Payment</DialogTitle>
            {lightboxCtx && (
              <>
                <input
                  id="guards-proof-reupload-input"
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file || !lightboxCtx) return;
                    setLightboxReuploadBusy(true);
                    try {
                      const newUrl = await adminReplaceGuardsProof(lightboxCtx.id, file, lightboxCtx.branchId);
                      toast.success('Payment proof replaced');
                      setLightboxUrl(newUrl);
                      refresh();
                    } catch (err: any) {
                      toast.error(err?.message || 'Failed to reupload payment proof');
                    } finally {
                      setLightboxReuploadBusy(false);
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={lightboxReuploadBusy}
                  onClick={() => document.getElementById('guards-proof-reupload-input')?.click()}
                  title="Reupload payment proof"
                >
                  <Upload className="h-4 w-4 mr-1" />
                  {lightboxReuploadBusy ? 'Uploading…' : 'Reupload'}
                </Button>
              </>
            )}
          </DialogHeader>
          {lightboxUrl && <SignedImage src={lightboxUrl} alt="Proof" className="w-full h-auto" />}
        </DialogContent>
      </Dialog>

      <StudentProfileDialog
        studentId={profileId}
        open={!!profileId}
        onOpenChange={(o) => !o && setProfileId(null)}
      />
      <InvoiceDetailDialog
        invoiceId={invoiceView?.id ?? null}
        invoiceNumber={invoiceView?.number ?? null}
        open={!!invoiceView}
        onOpenChange={(o) => !o && setInvoiceView(null)}
      />
      <GuardsCollectDialog
        row={collectRow}
        onOpenChange={(o) => !o && setCollectRow(null)}
        onSave={async (collectedAt, signature, itemKeys) => {
          if (!collectRow) return;
          const saved = await setGuardsCollected(collectRow.id, true, user?.email || 'staff', { collectedAt, signatureUrl: signature, itemKeys });
          qc.setQueryData<GuardsPurchaseRow[]>(['guards-purchases'], old => old?.map(r => r.id === collectRow.id ? { ...r, ...saved } : r));
          setCollectRow(null);
          refresh();
        }}
      />
      <GuardsInvoiceVariantDialog
        row={variantRow}
        saveLabel={collectAfterVariant ? 'Save & continue' : 'Save'}
        onOpenChange={(open) => {
          if (!open) {
            setVariantRow(null);
            setCollectAfterVariant(false);
          }
        }}
        onSaved={(updatedRow) => {
          const continueToCollection = collectAfterVariant;
          setVariantRow(null);
          setCollectAfterVariant(false);
          refresh();
          if (continueToCollection) setCollectRow(updatedRow);
        }}
      />
    </div>
  );
};

export default PublicGuardsPurchaseList;
