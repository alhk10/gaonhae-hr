import PaymentOverpaymentDetails from '@/components/common/PaymentOverpaymentDetails';
import { loose } from "@/lib/legacyTypes";
import { listStudentBranches } from '@/services/studentBranchesService';
/**
 * Unified Invoice Dialog Component
 * Handles create, view, edit, adjust, and refund workflows.
 * Based on CreateInvoiceDialog layout, extended with view/edit/refund capabilities.
 */

import { taxRound } from '@/utils/invoiceTotals';
import { editItemMetadata, inferInvoiceEditDiscount, invoiceEditTotals, linkedDiscountBase, recalcInvoiceEditLine, savedLineTaxInclusive } from '@/utils/invoiceEditLine';
import { invoiceDetailChanges } from '@/utils/invoiceDetailsEdit';
import { scanStoredPayments } from '@/hooks/usePaymentProofScan';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { hasClassTypeException } from '@/utils/classTypeEligibility';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import ProofOfPaymentUpload from '@/components/payment/ProofOfPaymentUpload';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { getAccessInvoiceCatalog, type AccessInvoiceCatalog } from '@/services/invoiceService';
import { transformProduct } from '@/services/productService';
import { siblingDiscountForBranch, siblingEligible, siblingAmountFor, siblingDiscountUsed, earlyPaymentDiscountFor, earlyDiscountForBranch, EARLY_PAYMENT_DISCOUNT, SIBLING_DISCOUNT_PARTIAL, AD_HOC_LESSON_PRODUCT, adHocWeekPrice, classLineUnitPrice } from '@/utils/schoolFeePlan';
import { canCombineGradingItems } from '@/utils/foundationGrading';
import { createInvoice, getSiblingDiscount, getInvoiceById, cancelInvoice, deleteInvoice, syncGradingRegistrationsForInvoice, type CreateInvoiceData, type Invoice, type InvoiceItem as ServiceInvoiceItem } from '@/services/invoiceService';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getStudentCreditBalance, applyCredit } from '@/services/studentCreditService';
import { createPayment, getPaymentsByInvoice, type Payment } from '@/services/paymentService';
import { getStudents } from '@/services/studentService';
import { getProducts, getProductCategories } from '@/services/productService';
import AddProductDialog from './AddProductDialog';
import { getGradingSlots, type GradingSlot } from '@/services/gradingService';
import { submitActionRequest } from '@/services/invoiceActionRequestService';
import InvoiceRefundChoiceField from '@/components/common/InvoiceRefundChoice';
import { createDeletionRequest } from '@/services/paymentDeletionRequestService';
import { refundLineItem, submitRefundRequest } from '@/services/invoiceRefundService';
import { supabase } from '@/integrations/supabase/client';
import { useInvoiceAccess } from '@/hooks/useInvoiceAccess';
import { useAuth } from '@/contexts/AuthContext';
import { calculateTotalDiscount, submitDiscountApproval, DISCOUNT_APPROVAL_THRESHOLD } from '@/services/invoiceDiscountApprovalService';
import { Loader2, Plus, Trash2, Check, ChevronsUpDown, Percent, DollarSign, Save, X, History, Ban, Wrench, Eye, CreditCard, Undo2, ScanSearch } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { COUNTRY_TAX_RATES, DEFAULT_TAX_RATE } from '@/config/constants';
import { staffInvoiceTotals, sgMembershipIncluded } from '@/utils/membership';
import { taxInclusiveFor } from '@/utils/taxMode';
import type { Term } from '@/services/termCalendarService';
import { getTerm, getTerms } from '@/services/termCalendarService';
import ClassScheduleSelector from '@/components/dashboard/ClassScheduleSelector';
import TermWeekStrip from '@/components/shared/TermWeekStrip';
import { formatCoverage, type StripWeek } from '@/utils/coverageWeeks';
import { resolveSplitCoverage, splitTermDiscounts, type SplitCoverageLine } from '@/utils/splitClassTerm';
import CreatePaymentDialog from './CreatePaymentDialog';
import InvoiceChangeLogDialog from './InvoiceChangeLogDialog';
import { differenceInYears, differenceInMonths, format, parseISO } from 'date-fns';
import { formatCurrency } from '@/utils/currencyUtils';
import { syncInvoiceSlotBookings } from '@/services/lessonBookingService';
import { logInvoiceChange } from '@/services/invoiceChangeLogService';
import { formatDate, toISODate } from '@/utils/dateFormat';
import { DatePicker } from '@/components/ui/date-picker';
import { calculateAgeDecimal } from '@/utils/birthDate';
import { calculateInvoiceOverpayment } from '@/utils/invoiceOverpayment';
import RefundAsCreditDialog from '@/components/sales/RefundAsCreditDialog';
import { canApplyScannedPaymentAmount, isSharedTransferPayment, sharedTransferNote } from '@/utils/sharedTransfer';

// ─── Props ──────────────────────────────────────────────────────────
interface InvoiceDialogProps {
  mode: 'create' | 'view' | 'edit';
  detailsOnly?: boolean | undefined;
  trigger?: React.ReactNode | undefined;
  invoiceId?: string | undefined;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  onInvoiceCreated?: (() => void) | undefined;
  onInvoiceUpdated?: (() => void) | undefined;
  branchId?: string | undefined;
  prefilledStudentId?: string | undefined;
  /**
   * When set (password-only /access sessions), create-mode saves are routed
   * through this callback instead of direct table writes, which require a
   * signed-in staff account.
   */
  onSubmitOverride?: ((payload: AccessInvoicePayload) => Promise<{ invoice_id: string; invoice_number: string }>) | undefined;
}

export interface AccessInvoicePayload extends CreateInvoiceData {
  credit_to_apply?: number | undefined;
  payment?: {
    amount: number;
    payment_date: string;
    payment_method: string;
    reference_number?: string | undefined;
    proof_of_payment_url?: string | undefined;
  } | null | undefined;
  actor?: string | undefined;
}

// ─── Types ──────────────────────────────────────────────────────────
interface InvoiceItem {
  product_id: string;
  product_name: string;
  description: string;
  quantity: number;
  unit_price: number;
  size_variant?: string | undefined;
  color_variant?: string | undefined;
  term_id?: string | undefined;
  term_name?: string | undefined;
  grading_slot_id?: string | undefined;
  grading_slot_title?: string | undefined;
  selected_class_slots?: string[] | undefined;
  discount_type?: 'percentage' | 'amount' | undefined;
  discount_value?: number | undefined;
  /** Sibling amount resolved for this student/term; applied while qty >= 4. */
  sibling_amount?: number | undefined;
  sibling_value?: number | undefined;
  term_weeks?: number | undefined;
  sibling_applied?: boolean | undefined;
  /** Early payment discount on this line (full 10/12-week term on or before term start). */
  early_start?: string | undefined;
  early_value?: number | undefined;
  sibling_removed?: boolean | undefined;
  early_removed?: boolean | undefined;
  sibling_forced?: boolean | undefined;
  early_forced?: boolean | undefined;
  /** Staff added this early discount by hand; the system never changes or removes it. */
  early_manual?: boolean | undefined;
  /** Normal weekly price and 1-week ad-hoc price for class lines. */
  weekly_price?: number | undefined;
  adhoc_price?: number | undefined;
  /** Staff confirmed a custom price on a 1-week class line. */
  price_override_logged?: boolean | undefined;
  /** Staff-picked first week this line pays for (yyyy-mm-dd); unset = next unpaid weeks. */
  coverage_start?: string | undefined;
  /** UI-only marker: this line's automatic discounts were calculated with another class line. */
  split_discount?: boolean | undefined;
  total: number;
}

interface ProductWithVariants {
  metadata?: any;
  id: string;
  name: string;
  sku: string;
  base_price: number;
  category_id?: string | undefined;
  available_variants?: { sizes?: string[] | undefined; colors?: string[] | undefined } | undefined;
  available_sizes?: string[] | undefined;
  requires_size?: boolean | undefined;
  requires_belt_level?: boolean | undefined;
  allowed_belt_levels?: string[] | undefined;
  allowed_class_types?: string[] | undefined;
  lesson_days?: string[] | undefined;
  lessons_per_week?: number | undefined;
  min_age?: number | null | undefined;
  max_age?: number | null | undefined;
}

interface EditableItem {
  id: string;
  isNew?: boolean | undefined;
  product_id: string;
  product_name: string;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  /** Saved line-level GST mode; required for mixed prepaid/membership invoices. */
  tax_inclusive?: boolean | undefined;
  size_variant?: string | undefined;
  color_variant?: string | undefined;
  metadata?: any;
  category_name?: string | undefined;
  is_lesson?: boolean | undefined;
  discount_type?: 'percentage' | 'amount' | undefined;
  discount_value?: number | undefined;
}

// ─── Constants ──────────────────────────────────────────────────────
const GRADING_CATEGORY_ID = '31514844-78dc-43f2-bf07-41d124d175e2';
const GRADING_DUPLICATE_CHECK_DAYS = 60;
const UNIFORMS_CATEGORY_ID = 'cb4591b5-71fc-49cd-85ba-fce2f7d5a90c';

// ─── Helpers ────────────────────────────────────────────────────────
function calculateAge(dateOfBirth: string): number {
  return calculateAgeDecimal(dateOfBirth);
}

const normalizeBelt = (belt: string): string => {
  if (!belt) return '';
  return belt.split(/[-\s]+/).map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
};

const isProductAvailableForBelt = (product: ProductWithVariants, studentBelt: string): boolean => {
  if (!product.requires_belt_level) return true;
  if (!product.allowed_belt_levels || product.allowed_belt_levels.length === 0) return true;
  const normalizedStudentBelt = normalizeBelt(studentBelt);
  if (!normalizedStudentBelt) return true;
  return product.allowed_belt_levels.includes(normalizedStudentBelt);
};

const fuzzyMatch = (target: string, query: string): boolean => {
  const t = target.toLowerCase();
  const q = query.toLowerCase();
  let ti = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const idx = t.indexOf(q[qi]!, ti);
    if (idx === -1) return false;
    ti = idx + 1;
  }
  return true;
};

const calculateLineTotal = (qty: number, price: number, discountType?: 'percentage' | 'amount', discountValue?: number): number => {
  const gross = qty * price;
  if (!discountType || !discountValue || discountValue <= 0) return gross;
  if (discountType === 'percentage') return gross - (gross * discountValue / 100);
  return gross - discountValue;
};

// ─── Sub-components ─────────────────────────────────────────────────
const StudentSearchSelect: React.FC<{
  students: Array<{id: string, name: string, status?: string | undefined}>;
  value: string;
  onValueChange: (value: string) => void;
  container?: HTMLElement | null | undefined;
  loading?: boolean | undefined;
}> = ({ students, value, onValueChange, container, loading }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selectedName = students.find(s => s.id === value)?.name;
  const filtered = search.trim() ? students.filter(s => fuzzyMatch(s.name, search.trim())) : students;

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setSearch(''); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} disabled={loading} className="w-full justify-between font-normal">
          {selectedName || <span className="text-muted-foreground">{loading ? 'Loading students...' : 'Select student'}</span>}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-full p-0 max-h-[60vh] overflow-hidden" style={{ width: 'var(--radix-popover-trigger-width)' }} container={container}>
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search student..." value={search} onValueChange={setSearch} />
          <CommandList className="max-h-[300px] overflow-y-auto overscroll-contain" onWheel={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()}>
            <CommandEmpty>No student found.</CommandEmpty>
            <CommandGroup>
              {filtered.map((student) => (
                <CommandItem key={student.id} value={student.id} onSelect={() => { onValueChange(student.id); setOpen(false); setSearch(''); }}>
                  <Check className={cn('mr-2 h-4 w-4', value === student.id ? 'opacity-100' : 'opacity-0')} />
                  {student.name}
                  {student.status === 'trial' && <span className="ml-1.5 text-[10px] bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 px-1.5 py-0.5 rounded-full font-medium">Trial</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

const ProductSearchSelect: React.FC<{
  products: ProductWithVariants[];
  value: string;
  onValueChange: (value: string) => void;
  outOfCriteriaIds?: Set<string> | undefined;
  container?: HTMLElement | null | undefined;
  onAddNew?: (() => void) | undefined;
}> = ({ products, value, onValueChange, outOfCriteriaIds, container, onAddNew }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selectedName = products.find(p => p.id === value)?.name;
  const baseFiltered = search.trim()
    ? products.filter(p => fuzzyMatch(p.name, search.trim()) || fuzzyMatch(p.sku, search.trim()) || p.allowed_class_types?.some(ct => fuzzyMatch(ct, search.trim())))
    : products;
  // Eligible items first, exception items at the bottom
  const filtered = [...baseFiltered].sort((a, b) => {
    const aEx = outOfCriteriaIds?.has(a.id) ? 1 : 0;
    const bEx = outOfCriteriaIds?.has(b.id) ? 1 : 0;
    return aEx - bEx;
  });

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setSearch(''); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} className="h-8 w-32 justify-between font-normal text-xs px-2">
          {selectedName ? <span className="truncate">{selectedName}</span> : <span className="text-muted-foreground">Product</span>}
          <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0 max-h-[60vh] overflow-hidden" container={container}>
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search product..." value={search} onValueChange={setSearch} />
          <CommandList
            className="max-h-[300px] overflow-y-auto overscroll-contain"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
          >
            <CommandEmpty>No products available for this branch.</CommandEmpty>
            <CommandGroup>
              {filtered.map((product) => (
                <CommandItem key={product.id} value={product.id} onSelect={() => { onValueChange(product.id); setOpen(false); setSearch(''); }}>
                  <Check className={cn('mr-2 h-4 w-4', value === product.id ? 'opacity-100' : 'opacity-0')} />
                  <div className="flex flex-col">
                    <span>{product.name}{outOfCriteriaIds?.has(product.id) ? <span className="ml-1 text-xs text-destructive font-medium">(exception)</span> : null}</span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
            {onAddNew && (
              <CommandGroup>
                <CommandItem
                  value="__add_new_product__"
                  onSelect={() => { setOpen(false); setSearch(''); onAddNew(); }}
                  className="text-primary font-medium"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add new product
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

const LineDiscountPopover: React.FC<{
  discountType?: 'percentage' | 'amount' | undefined;
  discountValue?: number | undefined;
  onChange: (type: 'percentage' | 'amount', value: number) => void;
  siblingAvailable?: number | undefined;
  earlyAvailable?: number | undefined;
  onAddSibling?: (() => void) | undefined;
  onAddEarly?: ((amount?: number) => void) | undefined;
  disabled?: boolean | undefined;
}> = ({ discountType = 'percentage', discountValue = 0, onChange, siblingAvailable, earlyAvailable, onAddSibling, onAddEarly, disabled = false }) => {
  const [open, setOpen] = useState(false);
  const [localType, setLocalType] = useState<'percentage' | 'amount'>(discountType);
  const [localValue, setLocalValue] = useState(discountValue.toString());
  const [earlyAmt, setEarlyAmt] = useState('');

  useEffect(() => { setLocalType(discountType); setLocalValue(discountValue.toString()); }, [discountType, discountValue]);

  const handleApply = () => { onChange(localType, parseFloat(localValue) || 0); setOpen(false); };
  const displayText = discountValue && discountValue > 0
    ? (discountType === 'percentage' ? `${discountValue}%` : `$${discountValue.toFixed(2)}`)
    : '-';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button disabled={disabled} variant="ghost" className="h-8 px-2 text-xs font-normal min-w-[40px]">{displayText}</Button>
      </PopoverTrigger>
      <PopoverContent className="w-48 p-3 space-y-2">
        <div className="flex gap-1">
          <Button type="button" size="sm" variant={localType === 'percentage' ? 'default' : 'outline'} className="h-7 flex-1" onClick={() => setLocalType('percentage')}><Percent className="h-3 w-3 mr-1" /> %</Button>
          <Button type="button" size="sm" variant={localType === 'amount' ? 'default' : 'outline'} className="h-7 flex-1" onClick={() => setLocalType('amount')}><DollarSign className="h-3 w-3 mr-1" /> $</Button>
        </div>
        <Input type="number" min="0" step="0.01" value={localValue} onChange={(e) => setLocalValue(e.target.value)} className="h-8" placeholder={localType === 'percentage' ? 'e.g. 10' : 'e.g. 5.00'} />
        <Button type="button" size="sm" className="w-full h-7" onClick={handleApply}>Apply</Button>
        {(siblingAvailable || earlyAvailable) ? (
          <div className="border-t pt-2 space-y-1">
            {siblingAvailable ? <Button type="button" size="sm" variant="outline" className="w-full h-7 text-xs" onClick={() => { onAddSibling?.(); setOpen(false); }}>Sibling discount (${siblingAvailable.toFixed(2)})</Button> : null}
            {earlyAvailable ? <div className="flex gap-1"><Input type="number" min="0" step="0.01" aria-label="Early payment discount amount" value={earlyAmt} onChange={(e) => setEarlyAmt(e.target.value)} placeholder={earlyAvailable.toFixed(2)} className="h-7 w-16 text-xs px-1" /><Button type="button" size="sm" variant="outline" className="flex-1 h-7 text-xs px-1" onClick={() => { const v = parseFloat(earlyAmt); onAddEarly?.(v > 0 ? v : earlyAvailable); setEarlyAmt(''); setOpen(false); }}>Early payment</Button></div> : null}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
};

// ─── Main Component ─────────────────────────────────────────────────
const InvoiceDialog: React.FC<InvoiceDialogProps> = ({
  mode: initialMode,
  detailsOnly = false,
  trigger,
  invoiceId,
  open: externalOpen,
  onOpenChange: externalOnOpenChange,
  onInvoiceCreated,
  onInvoiceUpdated,
  branchId: lockedBranchId,
  prefilledStudentId,
  onSubmitOverride,
}) => {
  const { user, userrole } = useAuth();
  const isSuperadmin = userrole === 'superadmin';
  const addProductTriggerRef = useRef<HTMLButtonElement>(null);
  // Password-only /access sessions can't read protected tables; load everything via one RPC.
  const accessMode = !!onSubmitOverride || (detailsOnly && !isSuperadmin) || (!user && !isSuperadmin);
  const catalogPromise = useRef<Promise<AccessInvoiceCatalog> | null>(null);
  const getCatalog = () => {
    if (!catalogPromise.current) catalogPromise.current = getAccessInvoiceCatalog(lockedBranchId || null).catch(e => { catalogPromise.current = null; throw e; });
    return catalogPromise.current;
  };



  // ─── Shared State ───────────────────────────────────────────────
  const [internalOpen, setInternalOpen] = useState(false);
  const isCreateMode = initialMode === 'create';
  const isControlled = externalOpen !== undefined;
  const dialogOpen = isControlled ? !!externalOpen : internalOpen;
  const setDialogOpen = isControlled
    ? (v: boolean) => externalOnOpenChange?.(v)
    : (v: boolean) => { setInternalOpen(v); externalOnOpenChange?.(v); };

  const [mode, setMode] = useState<'create' | 'view' | 'edit'>(initialMode);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();

  // ─── Shared Data ────────────────────────────────────────────────
  const [students, setStudents] = useState<Array<{id: string, name: string, email: string, branch_id?: string | undefined, status?: string | undefined, current_belt?: string | undefined, date_of_birth?: string | undefined, allowed_class_types?: string[] | undefined}>>([]);
  const [products, setProducts] = useState<ProductWithVariants[]>([]);
  // Limited Edition products: product_id -> { name, designs, sizes }
  const [leByProduct, setLeByProduct] = useState<Record<string, { name: string; designs: string[]; sizes: string[] }>>({});
  const [viewProducts, setViewProducts] = useState<Array<{id: string, name: string, sku: string, base_price: number, category_name?: string | undefined, is_lesson?: boolean | undefined, is_active?: boolean | undefined, tax_rate?: number | undefined, available_sizes?: string[] | undefined, available_variants?: any, allowed_class_types?: string[] | undefined, lesson_days?: string[] | undefined, lessons_per_week?: number | undefined, metadata?: any}>>([]);
  const [branches, setBranches] = useState<Array<{id: string, name: string, country: string | null}>>([]);
  const [categories, setCategories] = useState<Array<{id: string, name: string}>>([]);
  const [hiddenProductIds, setHiddenProductIds] = useState<Set<string>>(new Set());
  const [branchAvailableProductIds, setBranchAvailableProductIds] = useState<Set<string> | null>(null);
  const { accessibleBranches, isSuperadmin: isSuperadminAccess, canCreate } = useInvoiceAccess();

  // ─── Create Mode State ──────────────────────────────────────────
  const [studentStatusFilter, setStudentStatusFilter] = useState<'active' | 'trial' | 'all'>('active');
  const [selectedClassSlots, setSelectedClassSlots] = useState<string[]>([]);
  const [newCoverageStart, setNewCoverageStart] = useState<string | null>(null);
  const [editCoverage, setEditCoverage] = useState<Record<string, string>>({});
  const [branchTerms, setBranchTerms] = useState<Term[]>([]);
  const [standaloneEarly, setStandaloneEarly] = useState<number | null>(null);
  useEffect(() => { if (!externalOpen) setStandaloneEarly(null); }, [externalOpen]);
  const [termLoading, setTermLoading] = useState(false);
  const [termError, setTermError] = useState<string | null>(null);
  const [gradingSlots, setGradingSlots] = useState<GradingSlot[]>([]);
  const [gradingSlotsLoading, setGradingSlotsLoading] = useState(false);
  
  const [taxIncluded, setTaxIncluded] = useState<boolean | null>(null);
  const taxManuallySet = useRef(false);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);
  const [dialogContentEl, setDialogContentEl] = useState<HTMLElement | null>(null);

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const [formData, setFormData] = useState({ student_id: '', branch_id: '', notes: '', issue_date: todayISO() });
  // Shared term: class lessons valid at several branches (superadmin / all-branch password only)
  const [sharedBranchIds, setSharedBranchIds] = useState<string[]>([]);
  const canShareBranches = isSuperadmin || (() => { try { return sessionStorage.getItem('guards_list_all_branch_v1') === '1'; } catch { return false; } })();
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [newItem, setNewItem] = useState({ product_id: '', category_id: '', quantity: 1, unit_price: 0, size_variant: '', color_variant: '', term_id: '', grading_slot_id: '' });
  const { data: newTermStrip = [] } = useQuery<StripWeek[]>({
    queryKey: ['term-week-strip', formData.student_id, newItem.term_id, null],
    enabled: isCreateMode && dialogOpen && !!formData.student_id && !!newItem.term_id,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('term_week_strip', {
        p_student_id: formData.student_id,
        p_term_id: newItem.term_id,
        p_exclude_invoice: null,
      });
      if (error) throw error;
      return (data || []) as StripWeek[];
    },
  });

  // ─── View/Edit Mode State ──────────────────────────────────────
  const [invoice, setInvoice] = useState<(Invoice & { items: ServiceInvoiceItem[] }) | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const isDraftDeletable = invoice?.status === 'draft' && (invoice?.amount_paid || 0) === 0 && payments.length === 0;
  const [editItems, setEditItems] = useState<EditableItem[]>([]);
  const [editingClassSlots, setEditingClassSlots] = useState<Record<string, string[]>>({});
  const [termDataMap, setTermDataMap] = useState<Record<string, Term>>({});
  const [timetableTimeMap, setTimetableTimeMap] = useState<Record<string, { start_time: string; end_time: string }>>({});
  const [studentDob, setStudentDob] = useState<string | null>(null);
  const [viewStudentAllowedClassTypes, setViewStudentAllowedClassTypes] = useState<string[] | undefined>(undefined);
  const [editIssueDate, setEditIssueDate] = useState<string>(''); // YYYY-MM-DD, superadmin edits

  // Sub-dialog state
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelRefundChoice, setCancelRefundChoice] = useState<'credit' | 'none' | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [paymentToDelete, setPaymentToDelete] = useState<Payment | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);

  // Refund state
  const [refundItemId, setRefundItemId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundCreditOpen, setRefundCreditOpen] = useState(false);
  const [refundCreditItemId, setRefundCreditItemId] = useState<string | null>(null);
  const [pendingReq, setPendingReq] = useState<{ cancel_pending?: boolean | undefined; refund_item_ids?: string[] | undefined }>({});


  // Record-payment-with-invoice (create mode)
  const [recordPayment, setRecordPayment] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payAmountTouched, setPayAmountTouched] = useState(false);
  const [payDate, setPayDate] = useState(formData.issue_date);
  const [payDateTouched, setPayDateTouched] = useState(false);
  // Payment date defaults to the invoice date and follows it until staff pick a date manually.
  useEffect(() => {
    if (!payDateTouched && formData.issue_date) setPayDate(formData.issue_date);
  }, [formData.issue_date, payDateTouched]);
  const [payMethod, setPayMethod] = useState<'paynow' | 'cash' | 'bank_transfer' | 'credit'>('paynow');
  const [createCreditBalance, setCreateCreditBalance] = useState(0);
  const [payReference, setPayReference] = useState('');
  const [payProofFile, setPayProofFile] = useState<File | null>(null);

  const isPaidOrVerified = invoice?.status === 'paid' || invoice?.status === 'verified' || (invoice?.status as string) === 'partially_paid';
  const isCancelled = invoice?.status === 'cancelled';
  const isVerifiedLocked = invoice?.status === 'verified';
  const [deleteDraftOpen, setDeleteDraftOpen] = useState(false);
  const [deletingDraft, setDeletingDraft] = useState(false);
  const [overpaymentCreditPromptOpen, setOverpaymentCreditPromptOpen] = useState(false);

  // ─── Effects ────────────────────────────────────────────────────
  // Preload reference data once when component mounts (create mode only)
  useEffect(() => {
    if (!isCreateMode) return;
    loadStudents();
    loadProducts();
    loadBranches();
    loadCategories();
    loadGradingSlots();
  }, [isCreateMode]);

  // On dialog open: just apply locked branch + load view data for view/edit
  useEffect(() => {
    if (!dialogOpen) return;
    if (isCreateMode) {
      if (lockedBranchId) {
        setFormData(prev => ({ ...prev, branch_id: lockedBranchId }));
        loadBranchTerms(lockedBranchId);
      }
      if (prefilledStudentId) {
        setFormData(prev => ({ ...prev, student_id: prefilledStudentId }));
        setStudentStatusFilter('all');
      }
    } else {
      setMode(initialMode);
      loadInvoiceData();
      loadViewProducts();
      // Load branches so edit-mode tax-inclusive detection works
      if (branches.length === 0) loadBranches();
      // Load grading slots so the slot dropdown populates in edit/adjust mode
      if (gradingSlots.length === 0) loadGradingSlots();
    }
  }, [dialogOpen]);

  // Auto-select branch
  const availableBranches = branches
    .filter(b => !['Competition', 'Headquarters', 'Centralised Grading'].includes(b.name))
    .filter(b => (accessMode && (!lockedBranchId || b.id === lockedBranchId)) || isSuperadminAccess || canCreate(b.id));

  useEffect(() => {
    if (isCreateMode && availableBranches.length === 1 && !formData.branch_id) {
      handleInputChange('branch_id', availableBranches[0]!.id);
    }
  }, [availableBranches.length, formData.branch_id]);

  // Latest term start among class lines decides GST mode (Singapore GST-included from 2027 Term 1)
  const latestItemTermStart = useMemo(() => {
    const starts = items.map((it: any) => branchTerms.find(t => t.id === it.term_id)?.start_date).filter(Boolean) as string[];
    return starts.length ? starts.sort().slice(-1)[0] : null;
  }, [items, branchTerms]);

  // Apply country-default tax mode when branch is set (covers locked-branch flow)
  useEffect(() => {
    if (!isCreateMode) return;
    if (taxManuallySet.current) return;
    if (!formData.branch_id || branches.length === 0) return;
    const selectedBranch = branches.find(b => b.id === formData.branch_id);
    const country = selectedBranch?.country || null;
    setTaxIncluded(taxInclusiveFor(country, latestItemTermStart));
  }, [formData.branch_id, branches, isCreateMode, latestItemTermStart]);

  // Fetch hidden products + branch-available products
  useEffect(() => {
    const branchId = isCreateMode ? formData.branch_id : invoice?.branch_id;
    if (!branchId) {
      setHiddenProductIds(new Set());
      setBranchAvailableProductIds(null);
      return;
    }
    (async () => {
      try {
        const { data, error } = accessMode
          ? { data: (await getCatalog()).price_rules, error: null }
          : await supabase.from('price_rules').select('product_id, branch_id, is_active');
        if (error) throw error;
        const rules = data || [];

        // Hidden = explicit inactive override at this branch
        const hidden = new Set<string>(
          rules.filter(r => r.branch_id === branchId && r.is_active === false).map(r => r.product_id)
        );
        setHiddenProductIds(hidden);

        // Branch-available logic:
        // price_rules are per-branch price overrides, not availability gates.
        // A product is available at every branch unless explicitly hidden via
        // an inactive rule for that specific branch.
        // Source list depends on mode: create uses `products`, edit/view uses `viewProducts`.
        const sourceList = isCreateMode ? products : viewProducts;
        if (sourceList.length === 0) {
          setBranchAvailableProductIds(null);
          return;
        }
        const available = new Set<string>();
        for (const p of sourceList) {
          if (hidden.has(p.id)) continue;
          available.add(p.id);
        }
        setBranchAvailableProductIds(available);
      } catch {
        setHiddenProductIds(new Set());
        setBranchAvailableProductIds(null);
      }
    })();
  }, [formData.branch_id, invoice?.branch_id, products, viewProducts, isCreateMode]);

  // When entering edit mode, initialize from invoice (once per invoice load; don't wait for products)
  const editInitKey = useRef<string | null>(null);
  useEffect(() => {
    if (mode !== 'edit' || !dialogOpen) { editInitKey.current = null; }
  }, [mode, dialogOpen]);
  useEffect(() => {
    if (mode === 'edit' && invoice && editInitKey.current !== invoice.id) {
      editInitKey.current = invoice.id;
      const items: EditableItem[] = (invoice.items || []).map((item) => {
        const product = viewProducts.find(p => p.id === item.product_id);
        const meta = item.metadata as any;
        // Lock each saved line's GST mode before editItems or async term data can change it.
        const taxInclusive = savedLineTaxInclusive(item as any, editIsTaxInclusive);
        return {
          id: item.id,
          product_id: item.product_id,
          product_name: item.product_name || item.description,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          tax_rate: item.tax_rate > 1 ? item.tax_rate / 100 : item.tax_rate,
          tax_amount: item.tax_amount,
          total_amount: item.total_amount,
          tax_inclusive: taxInclusive,
          size_variant: item.size_variant,
          color_variant: meta?.color_variant || meta?.design || '',
          metadata: item.metadata,
          category_name: product?.category_name,
          is_lesson: product?.is_lesson,
          ...inferInvoiceEditDiscount(item as any, taxInclusive, (invoice.items || []).some((x: any) => x.metadata?.discount_for_item === item.id)),
        };
      });
      // Opening Edit must not reprice saved lines; recalculate only a line staff change.
      setEditItems(items);

      const slots: Record<string, string[]> = {};
      (invoice.items || []).forEach((item) => {
        const metadata = item.metadata as any;
        if (metadata?.selected_class_slots) slots[item.id] = [...metadata.selected_class_slots];
      });
      setEditingClassSlots(slots);
      setEditIssueDate(invoice.issue_date || '');
    }
  }, [mode, invoice, viewProducts, branches]);

  // Enrich edit lines with product details once products arrive
  useEffect(() => {
    if (mode !== 'edit' || viewProducts.length === 0) return;
    setEditItems(prev => prev.some(i => i.product_id && i.category_name === undefined)
      ? prev.map(i => {
          if (!i.product_id || i.category_name !== undefined) return i;
          const p = viewProducts.find(x => x.id === i.product_id);
          return p ? { ...i, category_name: p.category_name, is_lesson: p.is_lesson } : i;
        })
      : prev);
  }, [mode, viewProducts]);

  // Load term data and timetable times when invoice loads (view/edit)
  useEffect(() => {
    if (!invoice) return;
    // Student DOB and allowed_class_types
    (async () => {
      const { data } = accessMode ? { data: (await getCatalog()).students.find(s => s.id === invoice.student_id) } : await supabase.from('students').select('date_of_birth, allowed_class_types').eq('id', invoice.student_id).maybeSingle();
      if (data?.date_of_birth) setStudentDob(data.date_of_birth);
      if (data?.allowed_class_types) setViewStudentAllowedClassTypes(data.allowed_class_types as string[]);
    })();
    // Term data
    (async () => {
      const termIds = new Set<string>();
      invoice.items.forEach((item) => {
        const meta = item.metadata as any;
        if (meta?.term_id) termIds.add(meta.term_id);
        if (meta?.term_ids) (meta.term_ids as string[]).forEach(id => termIds.add(id));
      });
      if (termIds.size === 0) return;
      const map: Record<string, Term> = {};
      await Promise.all(Array.from(termIds).map(async (id) => { const t = accessMode ? (await getCatalog()).terms.find(t => t.id === id) : await getTerm(id); if (t) map[id] = t; }));
      setTermDataMap(map);
    })();
    // Timetable times
    (async () => {
      const ids = new Set<string>();
      invoice.items.forEach((item) => {
        const meta = item.metadata as any;
        if (meta?.selected_class_slots) (meta.selected_class_slots as string[]).forEach(s => { const id = s.split('_')[0]; if (id) ids.add(id); });
      });
      if (ids.size === 0) return;
      const { data } = await supabase.from('branch_timetables').select('id, start_time, end_time').in('id', Array.from(ids));
      if (data) {
        const map: Record<string, { start_time: string; end_time: string }> = {};
        data.forEach(t => { map[t.id] = { start_time: t.start_time, end_time: t.end_time }; });
        setTimetableTimeMap(map);
      }
    })();
    // Branch terms
    if (invoice.branch_id) {
      (accessMode ? getCatalog().then(c => c.terms.filter(t => t.branch_id === invoice.branch_id)) : getTerms(invoice.branch_id)).then(terms => setBranchTerms(terms)).catch(() => {});
    }
  }, [invoice]);

  const studentAge = useMemo(() => {
    if (isCreateMode) {
      const sel = students.find(s => s.id === formData.student_id);
      if (!sel?.date_of_birth) return 0;
      return calculateAge(sel.date_of_birth);
    }
    if (!studentDob) return 0;
    return differenceInYears(new Date(), parseISO(studentDob));
  }, [isCreateMode, formData.student_id, students, studentDob]);

  // ─── Data Loaders ─────────────────────────────────────────────
  const loadStudents = async () => {
    try {
      const response = accessMode ? { students: (await getCatalog()).students } : await getStudents(1, 1000);
      setStudents(response.students.map(s => ({
        id: s.id,
        name: s.display_name || `${s.first_name} ${s.last_name}`,
        email: s.email || '',
        branch_id: s.branch_id,
        status: s.status,
        current_belt: s.current_belt,
        date_of_birth: s.date_of_birth,
        allowed_class_types: (s as any).allowed_class_types || undefined
      })));
    } catch { toast.error('Failed to load students'); }
  };

  // Guard packages are inactive catalogue products (listed separately on /guards & /hello);
  // append them so staff can invoice them, priced per branch.
  const withPackages = async <T extends { products: any[] }>(res: T): Promise<T> => {
    try {
      const branchId = (isCreateMode ? formData.branch_id : invoice?.branch_id) || lockedBranchId || null;
      const { data } = await supabase.rpc('get_invoice_package_products' as any, { p_branch_id: branchId });
      const have = new Set(res.products.map((p: any) => p.id));
      const extra = ((data as any[]) || []).filter((p) => !have.has(p.id)).map(transformProduct);
      return { ...res, products: [...res.products, ...extra] };
    } catch { return res; }
  };

  const loadProducts = async () => {
    try {
      const response = await withPackages(accessMode ? { products: (await getCatalog()).products.map(transformProduct) } : await getProducts(1, 1000));
      setProducts(response.products.map(p => ({
        id: p.id, name: p.name, sku: p.sku, base_price: p.base_price, metadata: p.metadata,
        category_id: p.category_id, available_variants: p.available_variants,
        available_sizes: p.available_sizes, requires_size: p.requires_size,
        requires_belt_level: p.requires_belt_level, allowed_belt_levels: p.allowed_belt_levels,
        allowed_class_types: p.allowed_class_types, lesson_days: p.lesson_days,
        lessons_per_week: p.lessons_per_week, min_age: p.min_age, max_age: p.max_age
      })));
    } catch { toast.error('Failed to load products'); }
  };

  const loadViewProducts = async () => {
    try {
      const result = await withPackages(accessMode ? { products: (await getCatalog()).products.map(transformProduct) } : await getProducts(1, 1000));
      setViewProducts(result.products as any);
    } catch { console.error('Error loading products'); }
  };

  const loadBranches = async () => {
    try {
      const { data, error } = accessMode ? await supabase.rpc('get_public_branches') : await supabase.from('branches').select('id, name, country').order('name');
      if (error) throw error;
      setBranches(data || []);
    } catch { console.error('Error loading branches'); }
  };

  const loadCategories = async () => {
    try { setCategories(accessMode ? (await getCatalog()).categories : await getProductCategories()); } catch { console.error('Error loading categories'); }
  };

  const loadGradingSlots = async () => {
    setGradingSlotsLoading(true);
    try {
      // Include slots from the past 60 days so staff can still link an invoice
      // to a recent grading event when payment lags the actual grading day.
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - GRADING_DUPLICATE_CHECK_DAYS);
      const fromDateStr = toISODate(fromDate);
      setGradingSlots(accessMode ? ((await getCatalog()).grading_slots as GradingSlot[]) : await getGradingSlots({ status: 'active', from_date: fromDateStr }));
    } catch { console.error('Error loading grading slots'); }
    finally { setGradingSlotsLoading(false); }
  };

  // Keep current/upcoming terms plus the single most recent ended term,
  // so staff can bill for the term that just finished.
  const withPreviousTerm = (terms: Term[], today: string): Term[] => {
    const currentOrUpcoming = terms.filter(t => t.end_date >= today);
    const ended = terms.filter(t => t.end_date < today);
    const previous = ended.length > 0 ? [ended[ended.length - 1]] : [];
    return loose([...previous, ...currentOrUpcoming]);
  };

  const loadBranchTerms = async (branchId: string) => {
    if (!branchId) { setBranchTerms([]); return; }
    try {
      const today = toISODate(new Date());
      const { data, error } = accessMode ? { data: (await getCatalog()).terms.filter((t: any) => t.branch_id === branchId), error: null } : await supabase.from('term_calendars').select('*').eq('branch_id', branchId).eq('is_active', true).order('start_date', { ascending: true });
      if (error) throw error;
      setBranchTerms(withPreviousTerm((data || []) as Term[], today));
    } catch (error: any) {
      if (error?.code === 'PGRST301' || error?.message?.includes('JWT')) setTermError('Session expired. Please refresh the page.');
      setBranchTerms([]);
    }
  };


  const loadInvoiceData = async () => {
    if (!invoiceId) return;
    setLoading(true);
    try {
      const [invoiceData, paymentsData] = accessMode
        ? await (async () => {
            const { data, error } = await (supabase as any).rpc('access_get_invoice_for_edit', { p_password: sessionStorage.getItem('access_pw_v1') || '', p_invoice_id: invoiceId });
            if (error) throw error;
            return [data, (data?.payments || [])] as [any, any[]];
          })()
        : await Promise.all([getInvoiceById(invoiceId), getPaymentsByInvoice(invoiceId)]);
      if (invoiceData) setInvoice(invoiceData);
      setPayments(paymentsData);
      const { data: pr } = await (supabase as any).rpc('get_invoice_pending_requests', { p_invoice_id: invoiceId });
      if (pr) setPendingReq(pr);
    } catch {
      toast.error('Failed to load invoice details');
    } finally { setLoading(false); }
  };

  // ─── Create Mode Logic ─────────────────────────────────────────
  const { data: extraBranchLinks = [] } = useQuery({ queryKey: ['student-branches', 'all'], queryFn: () => listStudentBranches(), enabled: !!isCreateMode, staleTime: 60_000 });
  const filteredStudents = students.filter(s => {
    const matchesStatus = studentStatusFilter === 'all' ? (s.status === 'active' || s.status === 'trial') : s.status === studentStatusFilter;
    const matchesBranch = !formData.branch_id || s.branch_id === formData.branch_id || extraBranchLinks.some(l => l.student_id === s.id && l.branch_id === formData.branch_id);
    return matchesStatus && matchesBranch;
  }).sort((a, b) => a.name.localeCompare(b.name));

  useEffect(() => {
    if (isCreateMode && filteredStudents.length === 1 && !formData.student_id) {
      handleInputChange('student_id', filteredStudents[0]!.id);
    }
  }, [filteredStudents.length, formData.student_id, formData.branch_id]);

  const selectedStudent = students.find(s => s.id === formData.student_id);
  const studentBelt = selectedStudent?.current_belt || '';
  const studentAllowedClassTypes = selectedStudent?.allowed_class_types;

  const handleInputChange = async (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (field === 'branch_id') {
      setSelectedClassSlots([]);
      loadBranchTerms(value);
      if (!taxManuallySet.current) {
        const selectedBranch = branches.find(b => b.id === value);
        const country = selectedBranch?.country || null;
        setTaxIncluded(taxInclusiveFor(country, null));
      }
    }
  };

  const branchPriceCache = useRef<Record<string, Promise<Map<string, number>>>>({});
  const getBranchPrice = async (productId: string, branchId: string): Promise<number | null> => {
    if (!productId || !branchId) return null;
    try {
      if (!branchPriceCache.current[branchId]) {
        branchPriceCache.current[branchId] = (async () => {
          const { data, error } = await supabase.rpc('get_branch_unit_prices' as any, { p_branch_id: branchId });
          if (error) throw error;
          return new Map<string, number>(((data as any[]) || []).map(r => [r.product_id, Number(r.unit_price)]));
        })().catch(e => { delete branchPriceCache.current[branchId]; throw e; });
      }
      const v = (await branchPriceCache.current[branchId]).get(productId);
      return v == null || isNaN(v) ? null : v;
    } catch { return null; }
  };

  // Scheduled "new price from term" (product_term_prices) per branch: key `${productId}:${termId}`.
  const termPriceCache = useRef<Record<string, Promise<Map<string, number>>>>({});
  const getTermPrice = async (productId: string, branchId: string, termId?: string | null): Promise<number | null> => {
    if (!productId || !branchId || !termId) return null;
    try {
      if (!termPriceCache.current[branchId]) {
        termPriceCache.current[branchId] = (async () => {
          const { data, error } = await supabase.rpc('get_term_unit_prices' as any, { p_branch_id: branchId });
          if (error) throw error;
          return new Map<string, number>(((data as any[]) || []).map(r => [`${r.product_id}:${r.term_id}`, Number(r.unit_price)]));
        })().catch(e => { delete termPriceCache.current[branchId]; throw e; });
      }
      const v = (await termPriceCache.current[branchId]).get(`${productId}:${termId}`);
      return v == null || isNaN(v) ? null : v;
    } catch { return null; }
  };
  // Keep the new line's price on the term's scheduled price when a term is picked.
  useEffect(() => {
    const pid = newItem.product_id, tid = newItem.term_id, bid = formData.branch_id;
    if (!pid || !bid) return;
    let cancelled = false;
    (async () => {
      const tp = await getTermPrice(pid, bid, tid);
      const locked = Number(products.find(p => p.id === pid)?.base_price) > 0;
      if (tp == null && !locked) return;
      const price = tp ?? (await getBranchPrice(pid, bid)) ?? products.find(p => p.id === pid)?.base_price ?? null;
      if (!cancelled && price != null) setNewItem(prev => (prev.product_id === pid && prev.term_id === tid && prev.unit_price !== price ? { ...prev, unit_price: price } : prev));
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newItem.product_id, newItem.term_id, formData.branch_id]);

  const checkExistingGradingInvoice = async (studentId: string, productId: string) => {
    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - GRADING_DUPLICATE_CHECK_DAYS);
    try {
      const { data, error } = await supabase.from('invoice_items').select('product_id, products!inner(name, category_id), invoices!inner(student_id, created_at, status)').eq('product_id', productId).eq('invoices.student_id', studentId).neq('invoices.status', 'cancelled').gte('invoices.created_at', sixtyDaysAgo.toISOString());
      if (error || !data || data.length === 0) return { exists: false };
      const invoiceData = data[0]!.invoices as unknown as { created_at: string };
      const productData = data[0]!.products as unknown as { name: string };
      return { exists: true, productName: productData?.name, createdAt: invoiceData?.created_at };
    } catch { return { exists: false }; }
  };

  // Grading slots for the invoice branch. Staff can assign any slot —
  // belt/age eligibility is only enforced in the student portal and /hello.
  const getFilteredGradingSlots = (): GradingSlot[] => {
    let filtered = gradingSlots;
    if (formData.branch_id) filtered = filtered.filter(s => s.branch_id === formData.branch_id || (s.available_branch_ids && s.available_branch_ids.includes(formData.branch_id)));
    return filtered;
  };

  // Filtered products
  const filteredProducts = products.filter(p => {
    const matchesCategory = !newItem.category_id || p.category_id === newItem.category_id;
    const notHidden = !hiddenProductIds.has(p.id);
    const branchId = isCreateMode ? formData.branch_id : invoice?.branch_id;
    // If we have branch context AND availability data loaded, restrict to branch pool.
    const availableInBranch = !branchId || branchAvailableProductIds === null
      ? true
      : branchAvailableProductIds.has(p.id);
    // Staff can invoice any grading product — belt eligibility is only
    // enforced in the student portal and /hello.
    return matchesCategory && notHidden && availableInBranch;
  });

  const outOfCriteriaProductIds = useMemo(() => {
    if (!formData.student_id) return new Set<string>();
    const ids = new Set<string>();
    for (const p of products) {
      if (p.category_id === GRADING_CATEGORY_ID) continue;
      // Only consider products available at the current branch (if known)
      if (branchAvailableProductIds && !branchAvailableProductIds.has(p.id)) continue;
      const beltOk = isProductAvailableForBelt(p, studentBelt);
      const productAgeOk = studentAge <= 0 || ((p.min_age == null || studentAge >= p.min_age) && (p.max_age == null || studentAge <= p.max_age));
      if (!beltOk || !productAgeOk) ids.add(p.id);
    }
    return ids;
  }, [products, formData.student_id, studentBelt, studentAge, branchAvailableProductIds]);

  // Auto-select product
  useEffect(() => {
    if (isCreateMode && newItem.category_id && filteredProducts.length === 1 && !newItem.product_id) {
      handleProductChangeCreate(filteredProducts[0]!.id);
    }
  }, [filteredProducts.length, newItem.category_id, newItem.product_id]);

  // Auto-select term
  useEffect(() => {
    if (isCreateMode) {
      const categoryName = categories.find(c => c.id === newItem.category_id)?.name;
      if (categoryName === 'Classes' && branchTerms.length === 1 && !newItem.term_id) handleNewItemChange('term_id', branchTerms[0]!.id);
    }
  }, [branchTerms.length, newItem.category_id, newItem.term_id, categories]);

  // Auto-select grading slot
  useEffect(() => {
    if (isCreateMode) {
      const categoryName = categories.find(c => c.id === newItem.category_id)?.name;
      const filtered = getFilteredGradingSlots();
      if (categoryName === 'Grading' && filtered.length === 1 && !newItem.grading_slot_id) handleNewItemChange('grading_slot_id', filtered[0]!.id);
    }
  }, [gradingSlots, formData.branch_id, studentBelt, newItem.category_id, newItem.grading_slot_id, categories]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc('get_public_limited_editions' as any, { p_branch_id: (isCreateMode ? formData.branch_id : invoice?.branch_id) || formData.branch_id || null } as any);
      const map: Record<string, { name: string; designs: string[]; sizes: string[] }> = {};
      ((data as any[]) || []).forEach((l: any) => { if (l.product_id) map[l.product_id] = { name: l.name, designs: l.designs || [], sizes: l.sizes || [] }; });
      {
        const ids = Array.from(new Set([...(isCreateMode ? [...items.map((i: any) => i.product_id), newItem.product_id] : (editItems || []).map((i: any) => i.product_id))].filter(Boolean)));
        if (ids.length) {
          const { data: opts } = await supabase.rpc('get_limited_edition_options' as any, { p_product_ids: ids } as any);
          ((opts as any[]) || []).forEach((l: any) => { if (l.product_id && !map[l.product_id]) map[l.product_id] = { name: l.name, designs: l.designs || [], sizes: l.sizes || [] }; });
        }
      }
      setLeByProduct(map);
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.branch_id, invoice?.branch_id, isCreateMode, editItems.map((i: any) => i.product_id).join(','), items.map((i: any) => i.product_id).join(','), newItem.product_id]);
  const selectedProduct = products.find(p => p.id === newItem.product_id);
  const selectedLe = selectedProduct ? leByProduct[selectedProduct.id] : undefined;
  const sizeOptions = selectedLe?.sizes?.length ? selectedLe.sizes : selectedProduct?.available_variants?.sizes?.length ? selectedProduct.available_variants.sizes : (selectedProduct?.available_sizes || []);
  const colorOptions = selectedLe?.designs?.length ? selectedLe.designs : (selectedProduct?.available_variants?.colors || []);
  const selectedCategory = categories.find(c => c.id === newItem.category_id);
  const isUniformProduct = selectedProduct?.category_id === UNIFORMS_CATEGORY_ID;
  const showSizeInput = sizeOptions.length > 0 || selectedProduct?.requires_size || isUniformProduct;

  const handleCategoryChange = async (categoryId: string) => {
    let defaultQuantity = 1;
    let selectedTermId = '';
    setTermError(null);
    setSelectedClassSlots([]);
    const category = categories.find(c => c.id === categoryId);
    const selectedBranch = branches.find(b => b.id === formData.branch_id);
    if (category?.name === 'Classes') {
      if (selectedBranch?.country === 'Singapore') defaultQuantity = 12;
      else if (selectedBranch?.country === 'Australia') defaultQuantity = 10;
      if (formData.branch_id && branchTerms.length === 0) await loadBranchTerms(formData.branch_id);
      if (formData.branch_id && formData.student_id) selectedTermId = await refreshTermSelection(formData.branch_id, formData.student_id);
    }
    setNewItem(prev => ({ ...prev, category_id: categoryId, product_id: '', quantity: defaultQuantity, unit_price: 0, size_variant: '', color_variant: '', term_id: selectedTermId, grading_slot_id: '' }));
  };

  const handleProductChangeCreate = async (productId: string) => {
    const product = products.find(p => p.id === productId);
    const productCategory = product ? categories.find(c => c.id === product.category_id) : null;
    let selectedTermId = newItem.term_id;
    if (productCategory?.name === 'Classes' && formData.branch_id) {
      if (branchTerms.length === 0) await loadBranchTerms(formData.branch_id);
      if (formData.student_id) selectedTermId = await refreshTermSelection(formData.branch_id, formData.student_id);
    }
    let unitPrice = product?.base_price || 0;
    if (product && formData.branch_id) {
      const bp = await getBranchPrice(product.id, formData.branch_id);
      if (bp !== null) unitPrice = bp;
    }
    setNewItem(prev => ({ ...prev, product_id: productId, category_id: product?.category_id || prev.category_id, unit_price: unitPrice, size_variant: '', color_variant: '', term_id: selectedTermId }));
  };

  const handleNewItemChange = (field: string, value: any) => {
    if (field === 'term_id') setSelectedClassSlots([]);
    setNewItem(prev => {
      const updated = { ...prev, [field]: value };
      const isClasses = categories.find(c => c.id === updated.category_id)?.name === 'Classes'
        || categories.find(c => c.id === products.find(p => p.id === updated.product_id)?.category_id)?.name === 'Classes';
      const pname = products.find(p => p.id === updated.product_id)?.name || '';
      const perLesson = /ad[- ]?hoc|per[- ]lesson|casual|trial|private/i.test(pname);
      if (isClasses && !perLesson && updated.product_id && (field === 'term_id' || field === 'product_id') && updated.term_id) {
        const t: any = branchTerms.find(bt => bt.id === updated.term_id);
        updated.quantity = Number(t?.total_weeks) > 0 ? Number(t.total_weeks) : 10;
      }
      if (field === 'product_id' && value) {
        const product = products.find(p => p.id === value);
        if (product) { updated.size_variant = ''; updated.color_variant = ''; }
      }
      return updated;
    });
  };

  const refreshTermSelection = async (branchId: string, studentId: string): Promise<string> => {
    setTermLoading(true);
    setTermError(null);
    try {
      const today = toISODate(new Date());
      const { data: allTerms, error: termsError } = accessMode ? { data: (await getCatalog()).terms.filter((t: any) => t.branch_id === branchId), error: null } : await supabase.from('term_calendars').select('*').eq('branch_id', branchId).eq('is_active', true).order('start_date', { ascending: true });
      if (termsError) throw termsError;
      const availableTerms = withPreviousTerm((allTerms || []) as Term[], today);
      if (availableTerms.length === 0) return '';
      setBranchTerms(availableTerms);
      // Auto-pick only from current/upcoming terms — the previous term is manual-only.
      const currentOrUpcoming = availableTerms.filter(t => t.end_date >= today);
      const candidates = currentOrUpcoming.length > 0 ? currentOrUpcoming : availableTerms;
      // Find first term without existing invoice for this student
      for (const term of candidates) {
        const hasExisting = await checkExistingClassInvoice(studentId, term.id);
        if (!hasExisting) return term.id;
      }
      return candidates[0]!.id;
    } catch (error: any) {
      if (error?.code === 'PGRST301' || error?.message?.includes('JWT')) setTermError('Session expired. Please refresh the page.');
      return '';
    } finally { setTermLoading(false); }
  };

  const checkExistingClassInvoice = async (studentId: string, termId: string): Promise<boolean> => {
    if (!studentId || !termId || accessMode) return false;
    try {
      const { data: invoices } = await supabase.from('invoices').select('id').eq('student_id', studentId);
      if (!invoices?.length) return false;
      const { data: itemsData } = await supabase.from('invoice_items').select('id, metadata').in('invoice_id', invoices.map(i => i.id));
      return (itemsData || []).some(item => {
        const meta = item.metadata as any;
        return meta?.term_id === termId || (meta?.term_ids && (meta.term_ids as string[]).includes(termId));
      });
    } catch { return false; }
  };

  const addItem = async () => {
    if (!newItem.product_id) { toast.error('Please select a product'); return; }
    const product = products.find(p => p.id === newItem.product_id);
    if (!product) { toast.error('Product not found'); return; }
    if (showSizeInput && !newItem.size_variant) { toast.error('Please select or enter a size for this product'); return; }
    const le = leByProduct[product.id];
    if (le && le.designs.length > 0 && !newItem.color_variant) { toast.error('Please select a design for this Limited Edition item'); return; }
    if (le && le.sizes.length > 0 && !newItem.size_variant) { toast.error('Please select a size for this Limited Edition item'); return; }

    // Grading duplicate check
    if (product.category_id === GRADING_CATEGORY_ID) {
      const existingGrading = items.filter(i => products.find(p => p.id === i.product_id)?.category_id === GRADING_CATEGORY_ID);
      if (existingGrading.length > 0) {
        const names = [...existingGrading.map(i => products.find(p => p.id === i.product_id)?.name || ''), product.name || ''];
        if (!canCombineGradingItems(names)) {
          toast.error('Only 1 grading product allowed per invoice (Foundation 1, 2 and 3 steps may be combined).');
          return;
        }
        if (existingGrading.some(i => (i as any).grading_slot_id && newItem.grading_slot_id && (i as any).grading_slot_id !== newItem.grading_slot_id)) {
          toast.error('Combined foundation gradings must use the same grading slot.');
          return;
        }
      }
    }

    if (selectedCategory?.name === 'Classes' && branchTerms.length > 0 && !newItem.term_id) {
      toast.error('Please select a term for class items');
      return;
    }

    const term = branchTerms.find(t => t.id === newItem.term_id);
    const splittingExistingTerm = !!term && items.some((item) => item.term_id === term.id);
    const gradingSlot = gradingSlots.find(s => s.id === newItem.grading_slot_id);

    let siblingDiscountType: 'amount' | undefined;
    let siblingDiscountValue: number | undefined;
    let siblingAmount: number | undefined;
    let siblingBlocked = false;
    if (term && formData.student_id) {
      const accessStudent = accessMode ? (await getCatalog()).students.find((s: any) => s.id === formData.student_id) : null;
      const discount = accessMode ? (accessStudent && Number(accessStudent.sibling_count) >= 2 ? siblingDiscountForBranch(accessStudent.branch_id) : 0) : await getSiblingDiscount(formData.student_id);
      if (discount > 0) {
        const tw = Number((term as any).total_weeks) || null;
        const partial = !!tw && newItem.quantity < tw;
        const combinedWeeks = items.filter((item) => item.term_id === term.id).reduce((sum, item) => sum + item.quantity, 0) + newItem.quantity;
        const completesTerm = !!tw && combinedWeeks >= tw && items.some((item) => item.term_id === term.id);
        const usedOnLine = items.some(i => i.term_id === term.id && i.sibling_applied);
        const usedBefore = usedOnLine || ((!partial || completesTerm) && await siblingDiscountUsed(formData.student_id, term.id));
        siblingBlocked = usedBefore && !usedOnLine;
        if (usedBefore) {
          if (!splittingExistingTerm) toast.info('Sibling discount already used for this term');
        } else {
          siblingAmount = discount;
          const amt = siblingAmountFor(newItem.quantity, tw, discount);
          if (amt > 0) {
            siblingDiscountType = 'amount'; siblingDiscountValue = amt;
            if (!splittingExistingTerm) toast.info(`Sibling discount of $${amt.toFixed(2)} auto-applied`);
          } else if (!splittingExistingTerm) toast.info('Sibling discount needs at least 4 weeks');
        }
      }
    }

    const earlyAmt = selectedCategory?.name === 'Classes' && term ? earlyPaymentDiscountFor((term as any).start_date, newItem.quantity, Number((term as any).total_weeks) || null, undefined, earlyBranch) : 0;
    if (earlyAmt > 0) {
      siblingDiscountType = 'amount'; siblingDiscountValue = (siblingDiscountValue || 0) + earlyAmt;
      if (!splittingExistingTerm) toast.info(`Early payment discount of $${earlyAmt.toFixed(2)} auto-applied`);
    }

    let weeklyPrice: number | undefined; let adhocPrice: number | undefined; let unitPrice = newItem.unit_price;
    if (selectedCategory?.name === 'Classes' && term) {
      const adhoc = products.find(p => p.name === AD_HOC_LESSON_PRODUCT);
      if (adhoc) {
        const bp = formData.branch_id ? ((await getTermPrice(adhoc.id, formData.branch_id, newItem.term_id)) ?? (await getBranchPrice(adhoc.id, formData.branch_id))) : null;
        weeklyPrice = newItem.unit_price;
        adhocPrice = adHocWeekPrice((product as any).lessons_per_week, bp ?? adhoc.base_price);
        unitPrice = classLineUnitPrice(newItem.quantity, weeklyPrice, adhocPrice);
        if (unitPrice !== weeklyPrice) toast.info(`1 week uses the Ad-Hoc Lesson price ($${adhocPrice.toFixed(2)})`);
      }
    }
    const memTier = (product as any)?.metadata?.membership_tier as string | undefined;
    if (memTier && formData.branch_id) {
      // 2027 membership prices include GST; Basic is prorated $10 per remaining term (SQL `_membership_price`).
      const { data: mp } = await (supabase as any).rpc('membership_price', { p_branch_id: formData.branch_id, p_tier: memTier });
      if (mp != null) {
        unitPrice = Number(mp);
      }
    }
    const lineTotal = calculateLineTotal(newItem.quantity, unitPrice, siblingDiscountType, siblingDiscountValue);
    const item: InvoiceItem = {
      product_id: newItem.product_id, product_name: product.name,
      description: le ? `Limited Edition - ${le.name} (${[newItem.color_variant, newItem.size_variant].filter(Boolean).join(' / ')})` : product.name,
      quantity: newItem.quantity, unit_price: unitPrice, weekly_price: weeklyPrice, adhoc_price: adhocPrice,
      size_variant: newItem.size_variant || undefined, color_variant: newItem.color_variant || undefined,
      term_id: newItem.term_id || undefined, term_name: term?.name || undefined,
      coverage_start: newCoverageStart || undefined,
      grading_slot_id: newItem.grading_slot_id || undefined, grading_slot_title: gradingSlot?.title || undefined,
      selected_class_slots: selectedClassSlots.length > 0 ? [...selectedClassSlots] : undefined,
      discount_type: siblingDiscountType, discount_value: siblingDiscountValue,
      sibling_amount: siblingAmount, sibling_applied: !!siblingDiscountValue && (siblingDiscountValue - earlyAmt) > 0, sibling_value: siblingDiscountValue ? (siblingDiscountValue - earlyAmt) || undefined : undefined,
      early_start: (term as any)?.start_date, early_value: earlyAmt || undefined, term_weeks: Number((term as any)?.total_weeks) || undefined,
      total: lineTotal
    };
    let nextItems = [...items, item];
    if (term) {
      nextItems = recalcSplitDiscountGroup(nextItems, term.id, siblingBlocked ? 0 : undefined);
      const coverageLines = nextItems.map((line, index) => ({ line, index }))
        .filter(({ line }) => line.term_id === term.id)
        .map(({ line, index }) => ({
          id: String(index),
          weeks: line.quantity,
          coverageStart: line.coverage_start,
          label: line.product_name,
        }));
      const coverage = resolveSplitCoverage(newTermStrip, coverageLines);
      if (coverage.error) { toast.error(coverage.error); return; }
      nextItems = nextItems.map((line, index) => coverage.starts[String(index)] && line.term_id === term.id
        ? { ...line, coverage_start: coverage.starts[String(index)] }
        : line);
    }
    setItems(nextItems);
    if (splittingExistingTerm) toast.info('Discounts recalculated across the combined class weeks');
    setSelectedClassSlots([]);
    setNewCoverageStart(null);
    setNewItem({ product_id: '', category_id: '', quantity: 1, unit_price: 0, size_variant: '', color_variant: '', term_id: '', grading_slot_id: '' });
  };

  const removeItem = (index: number) => {
    const removed = items[index];
    let next = items.filter((_, i) => i !== index);
    if (removed?.term_id) next = recalcSplitDiscountGroup(next, removed.term_id);
    setItems(next);
  };

  const updateItemQuantity = (index: number, value: string) => {
    let u = [...items]; const q = value === '' ? 0 : (parseInt(value) || 1);
    u[index] = loose({ ...u[index], quantity: q });
    const it = u[index];
    if (it!.weekly_price != null && it!.adhoc_price != null && q > 0 && !it!.price_override_logged) {
      it!.unit_price = classLineUnitPrice(q, it!.weekly_price, it!.adhoc_price);
    }
    if (it!.sibling_amount && q > 0 && !it!.sibling_forced) {
      const prevVal = it!.sibling_applied ? (it!.sibling_value ?? it!.sibling_amount) : 0;
      const base = it!.discount_type === 'amount' ? (it!.discount_value || 0) - prevVal : 0;
      const amt = siblingAmountFor(q, it!.term_weeks, it!.sibling_amount);
      if (it!.sibling_applied && amt === 0) {
        it!.sibling_applied = false; it!.sibling_value = undefined; it!.discount_type = base > 0 ? 'amount' : undefined; it!.discount_value = base > 0 ? base : undefined;
        toast.info('Sibling discount removed: needs at least 4 weeks');
      } else if (amt > 0 && amt !== prevVal && !it!.sibling_removed && (it!.sibling_applied || !it!.discount_type || it!.discount_type === 'amount')) {
        it!.sibling_applied = true; it!.sibling_value = amt; it!.discount_type = 'amount'; it!.discount_value = base + amt;
        toast.info(`Sibling discount of $${amt.toFixed(2)} applied`);
      }
    }
    if (it!.early_start && q > 0 && !it!.early_forced) {
      const prevE = it!.early_value || 0;
      const e = earlyPaymentDiscountFor(it!.early_start, q, it!.term_weeks, undefined, earlyBranch);
      if (e !== prevE && !(it!.early_removed && e > 0) && (!it!.discount_type || it!.discount_type === 'amount')) {
        const base = (it!.discount_value || 0) - prevE;
        it!.early_value = e || undefined;
        it!.discount_value = base + e > 0 ? base + e : undefined;
        it!.discount_type = it!.discount_value ? 'amount' : undefined;
        toast.info(e > 0 ? `Early payment discount of $${e.toFixed(2)} applied` : 'Early payment discount removed: needs a full 10/12-week term');
      }
    }
    it!.total = calculateLineTotal(q || 1, it!.unit_price, it!.discount_type, it!.discount_value);
    if (it!.term_id) {
      const termId = it!.term_id;
      const strip = newItem.term_id === termId ? newTermStrip : (queryClient.getQueryData<StripWeek[]>(['term-week-strip', formData.student_id, termId, null]) || []);
      const coverageLines = u.map((line, lineIndex) => ({ line, lineIndex }))
        .filter(({ line }) => line.term_id === termId)
        .map(({ line, lineIndex }) => ({ id: String(lineIndex), weeks: line.quantity, coverageStart: line.coverage_start, label: line.product_name }));
      const coverage = resolveSplitCoverage(strip, coverageLines);
      if (coverage.error) { toast.error(coverage.error); return; }
      u = u.map((line, lineIndex) => coverage.starts[String(lineIndex)] && line.term_id === termId
        ? { ...line, coverage_start: coverage.starts[String(lineIndex)] }
        : line);
      u = recalcSplitDiscountGroup(u, termId);
    }
    setItems(u);
  };
  const finalizeItemQuantity = (index: number) => {
    if (items[index]!.quantity < 1) { const u = [...items]; u[index]!.quantity = 1; u[index]!.total = calculateLineTotal(1, u[index]!.unit_price, u[index]!.discount_type, u[index]!.discount_value); setItems(u); }
  };
  const updateItemPrice = (index: number, value: string) => {
    const u = [...items]; const p = value === '' ? 0 : (parseFloat(value) || 0);
    u[index]!.unit_price = p; u[index]!.total = calculateLineTotal(u[index]!.quantity, p, u[index]!.discount_type, u[index]!.discount_value);
    // Staff-typed price on a multi-week class line is a manual override: keep it when weeks change.
    // (1-week lines keep the ad-hoc price warning flow in finalizeItemPrice instead.)
    if (u[index]!.weekly_price != null && u[index]!.quantity !== 1) u[index]!.price_override_logged = true;
    setItems(u);
  };
  const finalizeItemPrice = (index: number) => {
    const cur = items[index];
    if (cur!.adhoc_price != null && cur!.quantity === 1 && !cur!.price_override_logged && Math.round(cur!.unit_price * 100) !== Math.round(cur!.adhoc_price * 100)) {
      const custom = cur!.unit_price; const adhoc = cur!.adhoc_price;
      setDiscountWarn({
        reason: `1 week of classes normally uses the Ad-Hoc Lesson price ($${adhoc.toFixed(2)}). You entered $${custom.toFixed(2)}.`,
        amount: Math.round((adhoc - custom) * 100) / 100, productName: cur!.product_name || cur!.description, termId: cur!.term_id,
        logReason: `1-week class price override: $${custom.toFixed(2)} used instead of ad-hoc price $${adhoc.toFixed(2)}`,
        apply: () => setItems(prev => prev.map((x, i) => i === index ? { ...x, price_override_logged: true } : x)),
        cancel: () => setItems(prev => prev.map((x, i) => i === index ? { ...x, unit_price: adhoc, total: calculateLineTotal(x.quantity, adhoc, x.discount_type, x.discount_value) } : x)),
      });
      return;
    }
    if (items[index]!.unit_price < 0) { const u = [...items]; u[index]!.unit_price = 0; u[index]!.total = calculateLineTotal(u[index]!.quantity, 0, u[index]!.discount_type, u[index]!.discount_value); setItems(u); }
  };
  const discountWarnConfirmed = useRef(false);
  const [discountWarn, setDiscountWarn] = useState<null | { reason: string; amount: number; productName: string; termId?: string | undefined; apply: () => void; cancel?: (() => void) | undefined; logReason?: string | undefined }>(null);
  /** Returns a warning reason when a manual discount needs staff override, else null. */
  const discountWarnReason = (prevType: string | undefined, prevValue: number | undefined, type: string, value: number, qty: number, termId?: string): string | null => {
    if (type !== 'amount' || !(value > 0)) return null;
    const prev = prevType === 'amount' ? (prevValue || 0) : 0;
    if (Math.round(value * 100) === 1000 || Math.round((value - prev) * 100) === 1000) {
      return 'A $10 discount is usually the early payment discount. It only applies when the full term is paid on or before the term start date (sibling discount needs at least 4 weeks).';
    }
    if (termId && value > prev && !siblingEligible(qty)) return 'Sibling / family discount needs at least 4 weeks paid on this line.';
    return null;
  };
  const logDiscountOverride = async (reason: string, amount: number, productName: string, termId?: string) => {
    const { error } = await (supabase as any).rpc('log_discount_override', {
      p_password: sessionStorage.getItem('access_pw_v1') || '', p_student_id: formData.student_id || null,
      p_branch_id: formData.branch_id || null, p_term_id: termId || null, p_product_name: productName, p_amount: amount, p_reason: reason,
    });
    if (error) console.warn('log_discount_override failed', error);
  };
  const updateItemDiscount = (index: number, type: 'percentage' | 'amount', value: number) => {
    const cur = items[index];
    const m = manualOf(cur!);
    const reason = discountWarnReason(m.type, m.value, type, value, cur!.quantity, cur!.term_id);
    if (reason) { setDiscountWarn({ reason, amount: value, productName: cur!.product_name || cur!.description, termId: cur!.term_id, apply: () => applyItemDiscount(index, type, value) }); return; }
    applyItemDiscount(index, type, value);
  };
  const applyItemDiscount = (index: number, type: 'percentage' | 'amount', value: number) => {
    setItems(prev => prev.map((x, i) => i !== index ? x : composeDiscount(x, type, value, sibOf(x), x.early_value || 0)));
  };
  // Sibling / early discounts are kept on the class line for saving (split into their own Discount lines by the DB),
  // but shown as separate rows here. Disc column shows only the manual part.
  const sibOf = (it: InvoiceItem) => it.sibling_applied ? (it.sibling_value ?? it.sibling_amount ?? 0) : 0;
  const manualOf = (it: InvoiceItem): { type?: 'percentage' | 'amount' | undefined; value: number } => {
    if (it.discount_type === 'percentage') return { type: 'percentage', value: it.discount_value || 0 };
    const v = Math.max(0, Math.round(((it.discount_value || 0) - sibOf(it) - (it.early_value || 0)) * 100) / 100);
    return { type: v > 0 ? 'amount' : undefined, value: v };
  };
  const composeDiscount = (it: InvoiceItem, mType: 'percentage' | 'amount' | undefined, mValue: number, sib: number, early: number): InvoiceItem => {
    const n = { ...it };
    const extras = sib + early;
    let manual = mValue || 0;
    if (mType === 'percentage' && extras > 0) manual = Math.round((n.quantity || 1) * n.unit_price * manual) / 100;
    n.sibling_applied = sib > 0; n.sibling_value = sib > 0 ? sib : undefined; n.early_value = early > 0 ? early : undefined;
    if (mType === 'percentage' && extras === 0) { n.discount_type = manual > 0 ? 'percentage' : undefined; n.discount_value = manual > 0 ? manual : undefined; }
    else { const t = manual + extras; n.discount_type = t > 0 ? 'amount' : undefined; n.discount_value = t > 0 ? t : undefined; }
    n.total = calculateLineTotal(n.quantity || 1, n.unit_price, n.discount_type, n.discount_value);
    return n;
  };
  const recalcSplitDiscountGroup = (list: InvoiceItem[], termId: string, siblingAvailable?: number): InvoiceItem[] => {
    const group = list.filter((item) => item.term_id === termId && item.term_weeks && (item.early_start || item.sibling_amount !== undefined));
    if (!group.length || (group.length < 2 && !group.some((item) => item.split_discount))) return list;
    const first = group[0];
    const allocations = splitTermDiscounts(group.map((item) => ({ id: String(list.indexOf(item)), weeks: item.quantity })), {
      termWeeks: first!.term_weeks,
      termStartDate: first!.early_start,
      siblingAmount: siblingAvailable ?? first!.sibling_amount ?? 0,
      branch: earlyBranch,
    });
    return list.map((item, index) => {
      if (!group.includes(item)) return item;
      const allocation = allocations[String(index)] || { early: 0, sibling: 0 };
      const manual = manualOf(item);
      const sibling = item.sibling_forced || item.sibling_removed ? sibOf(item) : allocation.sibling;
      const early = item.early_forced || item.early_removed || item.early_manual ? (item.early_value || 0) : allocation.early;
      return { ...composeDiscount(item, manual.type, manual.value, sibling, early), split_discount: group.length > 1 };
    });
  };
  const siblingRuleAmount = (it: InvoiceItem) => it.sibling_amount ? siblingAmountFor(it.quantity, it.term_weeks, it.sibling_amount) : 0;
  const earlyRuleAmount = (it: InvoiceItem) => it.early_start ? earlyPaymentDiscountFor(it.early_start, it.quantity, it.term_weeks, undefined, earlyBranch) : 0;
  // Buttons always offered on class lines; outside the rules staff confirm an override.
  const siblingAvailableFor = (it: InvoiceItem) => (!it.sibling_applied && it.sibling_amount) ? (siblingRuleAmount(it) || Math.min(SIBLING_DISCOUNT_PARTIAL, it.sibling_amount)) : 0;
  const earlyAvailableFor = (it: InvoiceItem) => (!it.early_value && it.early_start) ? (earlyRuleAmount(it) || earlyDiscountForBranch(earlyBranch)) : 0;
  const setLineExtra = (index: number, kind: 'sibling' | 'early', on: boolean, customAmt?: number) => {
    const cur = items[index]; const m = manualOf(cur!);
    const amt = on ? (kind === 'sibling' ? siblingAvailableFor(cur!) : (customAmt && customAmt > 0 ? Math.round(customAmt * 100) / 100 : earlyAvailableFor(cur!))) : 0;
    const inRule = kind === 'sibling' ? siblingRuleAmount(cur!) > 0 : earlyRuleAmount(cur!) > 0;
    const apply = () => {
      const sib = kind === 'sibling' ? amt : sibOf(cur!);
      const early = kind === 'early' ? amt : (cur!.early_value || 0);
      setItems(prev => prev.map((x, i) => i !== index ? x : { ...composeDiscount(x, m.type, m.value, sib, early), ...(kind === 'sibling' ? { sibling_removed: !on, sibling_forced: on && !inRule } : { early_removed: !on, early_forced: on, early_manual: on }) }));
    };
    if (!on) { logDiscountOverride(`Staff removed ${kind === 'sibling' ? 'sibling' : 'early payment'} discount`, kind === 'sibling' ? sibOf(cur!) : (cur!.early_value || 0), cur!.product_name || cur!.description, cur!.term_id); apply(); return; }
    if (!inRule) {
      const started = cur!.early_start && new Date(cur!.early_start).setHours(0,0,0,0) < new Date().setHours(0,0,0,0);
      const reason = kind === 'early'
        ? (started ? 'Term already started: early payment discount applies only when paid on or before the term start date.' : 'Not a full term: early payment discount needs a full 10/12-week term.')
        : 'Sibling discount needs at least 4 weeks paid on this line.';
      setDiscountWarn({ reason, amount: amt, productName: cur!.product_name || cur!.description, termId: cur!.term_id, apply, logReason: `Staff forced ${kind === 'sibling' ? 'sibling' : 'early payment'} discount: ${reason}` });
      return;
    }
    apply();
  };
  const discountRows = (item: InvoiceItem) => [
    ...(sibOf(item) > 0 ? [{ kind: 'sibling' as const, label: 'Sibling Discount', amt: sibOf(item) }] : []),
    ...(item.early_value ? [{ kind: 'early' as const, label: 'Early Payment Discount', amt: item.early_value }] : []),
  ];
  const lineGrossLessManual = (item: InvoiceItem) => item.total + sibOf(item) + (item.early_value || 0);

  // Bundle discount
  const BUNDLE_AMOUNTS: Record<string, number> = {
    'Headgear + Chestguard bundle': 10,
    'Arm + Shin + Groin Guard bundle': 10,
    'Gaonhae Arm + Shin + Groin Guard bundle': 20,
  };
  const calculateBundleDiscount = (): { amount: number; descriptions: string[] } => {
    let discount = 0; const descriptions: string[] = [];
    const names = items.map(i => i.product_name.toLowerCase());
    if (names.some(n => n.includes('adidas headgear')) && names.some(n => n.includes('adidas chestguard'))) { discount += 10; descriptions.push('Headgear + Chestguard bundle'); }
    if (names.some(n => n.includes('adidas arm guard')) && names.some(n => n.includes('adidas shin guard')) && names.some(n => n.includes('adidas groin guard'))) { discount += 10; descriptions.push('Arm + Shin + Groin Guard bundle'); }
    const selectedBranch = branches.find(b => b.id === formData.branch_id);
    const isMorley = selectedBranch?.name?.toLowerCase() === 'morley';
    if (isMorley
      && names.some(n => n.includes('gaonhae arm guard'))
      && names.some(n => n.includes('gaonhae shin guard'))
      && names.some(n => n.includes('gaonhae male groin guard') || n.includes('gaonhae female groin guard'))) {
      discount += 20; descriptions.push('Gaonhae Arm + Shin + Groin Guard bundle');
    }
    return { amount: discount, descriptions };
  };
  const bundleDiscount = calculateBundleDiscount();

  const getSelectedBranchTaxConfig = () => {
    const b = branches.find(br => br.id === formData.branch_id);
    const country = b?.country || null;
    const rate = country ? (COUNTRY_TAX_RATES[country] ?? DEFAULT_TAX_RATE) : DEFAULT_TAX_RATE;
    const isInclusive = taxIncluded !== null ? taxIncluded : taxInclusiveFor(country, latestItemTermStart);
    return { rate, isInclusive };
  };

  const calculateTotals = () => {
    const { rate, isInclusive } = getSelectedBranchTaxConfig();
    const country = branches.find(br => br.id === formData.branch_id)?.country;
    const lines = items.map(item => ({ amount: item.total, productMetadata: products.find(p => p.id === item.product_id)?.metadata }));
    if (!lines.some(line => sgMembershipIncluded(line.productMetadata, country))) {
      const itemsTotal = items.reduce((sum, item) => sum + item.total, 0) - bundleDiscount.amount - (standaloneEarly || 0);
      const subtotalBase = Math.round(itemsTotal * 100) / 100;
      const taxAmount = isInclusive ? taxRound(subtotalBase - subtotalBase / (1 + rate / 100)) : taxRound(subtotalBase * rate / 100);
      const total = isInclusive ? subtotalBase : Math.round((subtotalBase + taxAmount) * 100) / 100;
      return { subtotal: isInclusive ? total - taxAmount : subtotalBase, taxAmount, total, taxRate: rate, isInclusive };
    }
    if (bundleDiscount.amount || standaloneEarly) lines.push({ amount: -bundleDiscount.amount - (standaloneEarly || 0), productMetadata: undefined });
    const { subtotal, taxAmount, total } = staffInvoiceTotals(lines, rate / 100, isInclusive, country);
    return { subtotal, taxAmount, total, taxRate: rate, isInclusive };
  };
  const { subtotal, taxAmount, total, taxRate, isInclusive } = calculateTotals();

  // ─── Payment-with-invoice helpers (create mode) ───────────────
  const payBranchCountry = branches.find(b => b.id === formData.branch_id)?.country || 'Singapore';
  const payMethods = useMemo(() => {
    const methods = [
      { value: 'paynow', label: 'PayNow', hideFor: ['Australia'] },
      { value: 'cash', label: 'Cash', hideFor: ['Singapore'] },
      { value: 'bank_transfer', label: 'Bank Transfer', hideFor: [] as string[] },
    ];
    return methods.filter(m => !m.hideFor.includes(payBranchCountry));
  }, [payBranchCountry]);

  useEffect(() => {
    if (!isCreateMode || !formData.student_id) { setCreateCreditBalance(0); return; }
    let cancelled = false;
    (async () => {
      try {
        const bal = accessMode ? Number((await getCatalog()).students.find((s: any) => s.id === formData.student_id)?.credit_balance || 0) : await getStudentCreditBalance(formData.student_id);
        if (!cancelled) setCreateCreditBalance(Number(bal) || 0);
      } catch { if (!cancelled) setCreateCreditBalance(0); }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCreateMode, formData.student_id]);
  const creditCap = Math.max(0, Math.min(createCreditBalance, total));

  useEffect(() => {
    if (payMethod === 'credit') { if (createCreditBalance <= 0.004) setPayMethod((payBranchCountry === 'Singapore' ? 'paynow' : 'bank_transfer') as any); return; }
    if (!payMethods.some(m => m.value === payMethod)) {
      setPayMethod((payBranchCountry === 'Singapore' ? 'paynow' : 'bank_transfer') as any);
    }
  }, [payMethods, payBranchCountry, createCreditBalance]);

  useEffect(() => {
    if (recordPayment && !payAmountTouched) setPayAmount(total > 0 ? total.toFixed(2) : '');
  }, [recordPayment, total, payAmountTouched]);


  // Create submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.student_id) { toast.error('Please select a student'); return; }
    if (!formData.branch_id) { toast.error('Please select a branch'); return; }
    if (items.length === 0) { toast.error('Please add at least one item'); return; }
    if (recordPayment) {
      const amt = parseFloat(payAmount);
      if (!amt || amt <= 0) { toast.error('Please enter a valid payment amount'); return; }
      if (payMethod === 'credit' && Math.round(amt * 100) > Math.round(creditCap * 100)) { toast.error(`Only $${creditCap.toFixed(2)} credit can be used`); return; }
      if (!payProofFile && payMethod !== 'cash' && payMethod !== 'credit' && !isSuperadmin) { toast.error('Please upload proof of payment'); return; }
      if (Math.round(amt * 100) > Math.round(total * 100) && !window.confirm(`Payment exceeds the invoice total by $${(amt - total).toFixed(2)}. The excess will be stored as student credit. Continue?`)) return;
    }
    setLoading(true);
    try {
      // Duplicate grading check
      for (const item of items) {
        const product = products.find(p => p.id === item.product_id);
        if (product?.category_id === GRADING_CATEGORY_ID) {
          const dup = await checkExistingGradingInvoice(formData.student_id, item.product_id);
          if (dup.exists) { toast.error(`Duplicate grading: "${dup.productName}" already exists.`); setLoading(false); return; }
        }
      }

      const combinedNotes = formData.notes?.trim() || undefined;

      const invoiceItems = items.map(item => {
        const ld = item.discount_type && item.discount_value && item.discount_value > 0 ? { discount_type: item.discount_type, discount_value: item.discount_value } : undefined;
        return {
          product_id: item.product_id, description: item.description, quantity: item.quantity, unit_price: item.unit_price,
          size_variant: item.size_variant || undefined, total_override: item.total,
          metadata: { ...(sgMembershipIncluded(products.find(p => p.id === item.product_id)?.metadata, branches.find(b => b.id === formData.branch_id)?.country) ? { gst_included: true, tax_inclusive: true } : {}), ...(item.term_id ? { term_id: item.term_id } : {}), ...(item.term_id && item.coverage_start ? { coverage_start: item.coverage_start } : {}), ...(item.selected_class_slots?.length ? { selected_class_slots: item.selected_class_slots } : {}), ...(item.grading_slot_id ? { grading_slot_id: item.grading_slot_id } : {}), ...(ld ? { line_discount: ld } : {}), ...(item.color_variant ? { color_variant: item.color_variant, ...(leByProduct[item.product_id] ? { design: item.color_variant, limited_edition: true } : {}) } : {}), ...(item.sibling_applied && item.sibling_amount ? { sibling_discount: true, sibling_discount_amount: item.sibling_value ?? item.sibling_amount } : {}), ...(item.early_value && item.discount_type === 'amount' ? { early_payment_discount: true, early_payment_discount_amount: item.early_value, ...(item.early_manual ? { manual_early: true } : {}) } : {}), ...(canShareBranches && sharedBranchIds.length && categories.find(c => c.id === products.find(p => p.id === item.product_id)?.category_id)?.name === 'Classes' ? { valid_branch_ids: Array.from(new Set([formData.branch_id, ...sharedBranchIds])) } : {}) }
        };
      });

      if (standaloneEarly && standaloneEarly > 0 && discountProductIds.early && term4) {
        invoiceItems.push({ product_id: discountProductIds.early, description: `${term4.name} Early Payment Discount`, quantity: 1, unit_price: -standaloneEarly, size_variant: undefined, total_override: -standaloneEarly, metadata: { discount_kind: 'early', manual_early: true, standalone: true, discount_term_id: term4.id } as any });
      }
      if (bundleDiscount.amount > 0) {
        for (const desc of bundleDiscount.descriptions) {
          const amt = BUNDLE_AMOUNTS[desc] ?? 10;
          invoiceItems.push({ product_id: items[0]!.product_id, description: `Bundle Discount: ${desc}`, quantity: 1, unit_price: -amt, size_variant: undefined, total_override: -amt, metadata: { is_bundle_discount: true, bundle_description: desc } as any });
        }
      }

      const invoiceData: CreateInvoiceData = {
        student_id: formData.student_id, branch_id: formData.branch_id || undefined,
        payment_terms_days: 30, notes: combinedNotes,
        tax_included: taxIncluded !== null ? taxIncluded : undefined,
        ...(isSuperadmin && formData.issue_date ? { issue_date: formData.issue_date } : {}),
        items: invoiceItems
      };


      const hasException = items.some(i => outOfCriteriaProductIds.has(i.product_id));
      const totalDisc = calculateTotalDiscount(items);
      const needsDiscountApproval = totalDisc > DISCOUNT_APPROVAL_THRESHOLD && userrole !== 'superadmin';
      const needsExceptionApproval = hasException && userrole !== 'superadmin';

      if (needsDiscountApproval || needsExceptionApproval) {
        const studentName = students.find(s => s.id === formData.student_id)?.name || 'Unknown';
        const branchName = branches.find(b => b.id === formData.branch_id)?.name || null;
        const totalAmount = items.reduce((sum, i) => sum + i.total, 0);
        const reasons: string[] = [];
        if (needsDiscountApproval) reasons.push(`Discount exceeds $${DISCOUNT_APPROVAL_THRESHOLD} threshold`);
        if (needsExceptionApproval) reasons.push('Includes out-of-criteria products');
        const approvalReason = reasons.join(' & ');
        await submitDiscountApproval(invoiceData, studentName, branchName, totalDisc, totalAmount, user?.email || null, approvalReason);
        toast.success(needsExceptionApproval ? 'Invoice includes exception products — submitted for approval.' : `Discount of $${totalDisc.toFixed(2)} requires approval. Request submitted.`);
        setDialogOpen(false); resetForm(); onInvoiceCreated?.(); return;
      }

      // Password-only /access sessions: route the save through the secure
      // database function instead of direct table writes.
      if (onSubmitOverride) {
        const invTotal = items.reduce((s, i) => s + i.total, 0);
        let creditToApply = 0;
        try {
          const creditBalance = accessMode ? Number((await getCatalog()).students.find((s: any) => s.id === formData.student_id)?.credit_balance || 0) : await getStudentCreditBalance(formData.student_id);
          if (creditBalance > 0) creditToApply = Math.min(creditBalance, invTotal);
        } catch { /* non-fatal */ }
        if (recordPayment && payMethod === 'credit') creditToApply = Math.min(creditToApply, parseFloat(payAmount) || 0);

        let payment: AccessInvoicePayload['payment'] = null;
        if (recordPayment) {
          const requested = parseFloat(payAmount) || 0;
          const amountToPay = payMethod === 'credit' ? 0 : Math.max(0, requested - creditToApply);
          if (amountToPay > 0) {
            let proofUrl: string | undefined;
            if (payProofFile) {
              const fileExt = payProofFile.name.split('.').pop();
              const fileName = `access/${formData.student_id}/${Date.now()}.${fileExt}`;
              const { error: uploadError } = await supabase.storage.from('payment-proofs').upload(fileName, payProofFile);
              if (uploadError) throw new Error(`Failed to upload proof: ${uploadError.message}`);
              proofUrl = supabase.storage.from('payment-proofs').getPublicUrl(fileName).data.publicUrl;
            }
            payment = {
              amount: amountToPay,
              payment_date: payDate,
              payment_method: payMethod,
              reference_number: payReference || undefined,
              proof_of_payment_url: proofUrl,
            };
          }
        }

        const result = await onSubmitOverride({
          ...invoiceData,
          credit_to_apply: creditToApply,
          payment,
          actor: user?.email || 'access',
        });
        if (payment?.proof_of_payment_url) {
          const newId = (result as any)?.invoice_id ?? (result as any)?.id;
          if (newId) void scanStoredPayments({ invoiceIds: [newId] });
        }
        toast.success(`Invoice ${result.invoice_number} created successfully${creditToApply > 0 ? ` — $${creditToApply.toFixed(2)} credit applied` : ''}`);
        setDialogOpen(false); resetForm(); onInvoiceCreated?.(); return;
      }

      const createdInvoice = await createInvoice(invoiceData);
      // Auto-apply credits
      let creditApplied = 0;
      try {
        const creditBalance = accessMode ? Number((await getCatalog()).students.find((s: any) => s.id === formData.student_id)?.credit_balance || 0) : await getStudentCreditBalance(formData.student_id);
        if (creditBalance > 0 && createdInvoice?.id) {
          const invTotal = items.reduce((s, i) => s + i.total, 0);
          let creditToApply = Math.min(creditBalance, invTotal);
          if (recordPayment && payMethod === 'credit') creditToApply = Math.min(creditToApply, parseFloat(payAmount) || 0);
          if (creditToApply > 0) {
            await applyCredit(formData.student_id, createdInvoice.id, createdInvoice.invoice_number || '', creditToApply, user?.email || undefined);
            await createPayment({ invoice_id: createdInvoice.id, amount: creditToApply, payment_date: toISODate(new Date()), payment_method: 'credit', notes: 'Auto-applied from student credit balance', verified_by: 'auto_credit' });
            creditApplied = creditToApply;
            toast.success(`Student credit of $${creditToApply.toFixed(2)} automatically applied`);
          }
        }
      } catch { /* non-fatal */ }

      // Record payment in the same step (optional)
      if (recordPayment && createdInvoice?.id) {
        const requested = parseFloat(payAmount) || 0;
        const amountToPay = payMethod === 'credit' ? 0 : Math.max(0, requested - creditApplied);
        if (amountToPay > 0) {
          try {
            let proofUrl: string | undefined;
            if (payProofFile) {
              const fileExt = payProofFile.name.split('.').pop();
              const fileName = `${createdInvoice.id}/${Date.now()}.${fileExt}`;
              const { error: uploadError } = await supabase.storage.from('payment-proofs').upload(fileName, payProofFile);
              if (uploadError) throw new Error(`Failed to upload proof: ${uploadError.message}`);
              proofUrl = supabase.storage.from('payment-proofs').getPublicUrl(fileName).data.publicUrl;
            }
            await createPayment({
              invoice_id: createdInvoice.id,
              amount: amountToPay,
              payment_date: payDate,
              payment_method: payMethod as Exclude<typeof payMethod, "credit">,
              reference_number: payReference || undefined,
              proof_of_payment_url: proofUrl,
            });
            if (proofUrl) void scanStoredPayments({ invoiceIds: [createdInvoice.id] });
            toast.success(`Invoice created and payment of $${amountToPay.toFixed(2)} recorded`);
            setDialogOpen(false); resetForm(); onInvoiceCreated?.(); return;
          } catch (payErr) {
            toast.error(`Invoice created, but recording the payment failed: ${payErr instanceof Error ? payErr.message : 'Unknown error'}`);
            setDialogOpen(false); resetForm(); onInvoiceCreated?.(); return;
          }
        }
      }

      toast.success('Invoice created successfully');
      setDialogOpen(false); resetForm(); onInvoiceCreated?.();
    } catch (err) { console.error('Create invoice failed:', err); toast.error(`Failed to create invoice${err instanceof Error && err.message ? `: ${err.message}` : ''}`); }
    finally { setLoading(false); }
  };

  const resetForm = () => {
    setFormData({ student_id: '', branch_id: lockedBranchId || '', notes: '', issue_date: todayISO() });
    setItems([]); setNewItem({ product_id: '', category_id: '', quantity: 1, unit_price: 0, size_variant: '', color_variant: '', term_id: '', grading_slot_id: '' });
    setBranchTerms([]); setTermError(null); setSelectedClassSlots([]); setTaxIncluded(null); taxManuallySet.current = false;
    setRecordPayment(false); setPayAmount(''); setPayAmountTouched(false); setPayDate(todayISO()); setPayDateTouched(false);
    setPayReference(''); setPayProofFile(null);
  };

  // ─── Edit Mode Logic ───────────────────────────────────────────
  // Tax config for edit mode — identical to Create Invoice (branch country rate + inclusion rule)
  const editCountry = useMemo(() => {
    if (!invoice?.branch_id) return null;
    return branches.find(br => br.id === invoice.branch_id)?.country || null;
  }, [invoice?.branch_id, branches]);
  // Default for new lines only. Saved lines keep their own tax_inclusive flag so
  // loading terms cannot turn prepaid GST into a discount or reprice memberships.
  const editIsTaxInclusive = useMemo(() => {
    const starts = (invoice?.items || []).map((it: any) => branchTerms.find(t => t.id === (it.term_id || it.metadata?.term_id))?.start_date).filter(Boolean) as string[];
    const on = (starts.sort().slice(-1)[0] || (invoice as any)?.issue_date || '').slice(0, 10);
    return taxInclusiveFor(editCountry, on || null, (invoice as any)?.issue_date || undefined);
  }, [editCountry, invoice, branchTerms]);
  const editTaxRatePct = editCountry ? (COUNTRY_TAX_RATES[editCountry] ?? DEFAULT_TAX_RATE) : DEFAULT_TAX_RATE;

  const earlyBranch: string | undefined = (formData as any)?.branch_id || (invoice as any)?.branch_id || undefined;
  const recalcItem = (item: EditableItem, list: EditableItem[] = editItems): EditableItem => recalcInvoiceEditLine(item, editTaxRatePct, editIsTaxInclusive, linkedDiscountBase(list as any, item.id));
  // When a linked Discount row is removed or changed, its class line's GST follows.
  const syncDiscountParents = (prev: EditableItem[], next: EditableItem[]): EditableItem[] => next.map(item => (
    !item.metadata?.discount_kind && linkedDiscountBase(prev as any, item.id) !== linkedDiscountBase(next as any, item.id) ? recalcItem(item, next) : item
  ));

  const editTotals = useMemo(() => {
    const totals = invoiceEditTotals(editItems, editIsTaxInclusive);
    return { ...totals, balanceDue: totals.total - (invoice?.amount_paid || 0) };
  }, [editItems, invoice?.amount_paid, editIsTaxInclusive]);
  const editOverpayment = calculateInvoiceOverpayment(editTotals.total, invoice?.amount_paid || 0);

  const handleAddEditItem = () => {
    setEditItems(prev => [...prev, { id: `new_${Date.now()}`, isNew: true, product_id: '', product_name: '', description: '', quantity: 1, unit_price: 0, tax_rate: 0, tax_amount: 0, total_amount: 0 }]);
  };

  const handleRemoveEditItem = (itemId: string) => {
    setEditItems(prev => {
      const removed = prev.find((item) => item.id === itemId);
      const next = syncDiscountParents(prev, prev.filter(i => i.id !== itemId && (i as any).metadata?.discount_for_item !== itemId));
      const termId = (removed?.metadata as any)?.term_id;
      return termId ? syncEditSplitDiscountGroup(next, termId) : next;
    });
    setEditingClassSlots(prev => { const n = { ...prev }; delete n[itemId]; return n; });
  };

  const handleEditProductChange = (itemId: string, productId: string) => {
    const product = viewProducts.find(p => p.id === productId);
    if (!product) return;
    const rawTaxRate = product.tax_rate ?? (COUNTRY_TAX_RATES['Singapore'] ?? 0);
    const taxRate = rawTaxRate > 1 ? rawTaxRate / 100 : rawTaxRate;
    setEditItems(prev => prev.map(item => {
      if (item.id !== itemId) return item;
      return recalcItem({ ...item, product_id: productId, product_name: product.name, description: product.name, unit_price: product.base_price, tax_rate: taxRate, tax_inclusive: sgMembershipIncluded(product.metadata, editCountry) || editIsTaxInclusive, metadata: { ...item.metadata, tax_inclusive: sgMembershipIncluded(product.metadata, editCountry) || editIsTaxInclusive }, category_name: product.category_name, is_lesson: product.is_lesson }, prev);
    }));
    const bId = invoice?.branch_id;
    if (bId) getBranchPrice(productId, bId).then(bp => {
      if (bp === null) return;
      setEditItems(prev => prev.map(item => item.id === itemId && item.product_id === productId ? recalcItem({ ...item, unit_price: bp }, prev) : item));
    });
  };

  const handleEditItemFieldChange = (itemId: string, field: string, value: number | string) => {
    if (detailsOnly && field !== 'size_variant' && field !== 'color_variant') return;
    setEditItems(prev => {
      const next = syncDiscountParents(prev, prev.map(item => {
      if (item.id !== itemId) return item;
      const updated: any = { ...item, [field]: value };
      if (field === 'size_variant' || field === 'color_variant') {
        const le = leByProduct[item.product_id] || ((item.metadata as any)?.limited_edition ? { name: String(item.description || '').replace(/^Limited Edition - /, '').replace(/\s*\([^)]*\)\s*$/, '') } : null);
        if (le) {
          const opts = [updated.color_variant, updated.size_variant].filter(Boolean).join(' / ');
          updated.description = `Limited Edition - ${le.name}${opts ? ` (${opts})` : ''}`;
          updated.metadata = { ...(item.metadata || {}), limited_edition: true, design: updated.color_variant || undefined, size: updated.size_variant || undefined };
        }
        return updated;
      }
      if (item.metadata?.discount_kind && (field === 'unit_price' || field === 'quantity')) {
        updated.metadata = { ...(updated.metadata || {}), split_manual: true };
      }
      return recalcItem(updated, prev);
      }));
      const termId = field === 'quantity' ? (next.find((item) => item.id === itemId)?.metadata as any)?.term_id : null;
      return termId ? syncEditSplitDiscountGroup(next, termId) : next;
    });
  };

  const handleEditItemDiscountChange = (itemId: string, type: 'percentage' | 'amount', value: number) => {
    const cur: any = editItems.find(i => i.id === itemId);
    const reason = cur ? discountWarnReason(cur.discount_type, cur.discount_value, type, value, cur.quantity, cur.term_id || cur.metadata?.term_id) : null;
    if (reason && cur) { setDiscountWarn({ reason, amount: value, productName: cur.product_name || cur.description, termId: cur.term_id || cur.metadata?.term_id, apply: () => applyEditItemDiscount(itemId, type, value) }); return; }
    applyEditItemDiscount(itemId, type, value);
  };
  // ─── Edit mode: Early payment / Sibling discount buttons add separate Discount lines ───
  const [editSiblingAmount, setEditSiblingAmount] = useState(0);
  const [discountProductIds, setDiscountProductIds] = useState<{ early?: string | undefined; sibling?: string | undefined; early2027?: string | undefined }>({});
  useEffect(() => {
    if (discountProductIds.early) return;
    (async () => {
      const { data } = await (supabase as any).from('products').select('id, metadata').in('metadata->>discount_kind', ['early', 'sibling', 'early_2027']);
      const ids: any = {}; (data || []).forEach((r: any) => { const k = r.metadata?.discount_kind === 'early_2027' ? 'early2027' : r.metadata?.discount_kind; if (k && !ids[k]) ids[k] = r.id; });
      if (ids.early) setDiscountProductIds(prev => ({ ...ids, ...prev }));
    })().catch(() => {});
  }, []);
  // Manual Term 4 2026 early discount (bridging until automatic discounts cover it).
  const term4 = useMemo(() => branchTerms.find(t => /term\s*4/i.test(t.name || '') && String(t.start_date || '').startsWith('2026')), [branchTerms]);
  const addStandaloneEarlyEdit = () => {
    if (!term4 || !discountProductIds.early) return;
    const amt = earlyDiscountForBranch(earlyBranch);
    setEditItems(prev => [...prev, recalcItem({ id: `new_early_sa_${Date.now()}`, isNew: true, product_id: discountProductIds.early!, product_name: `${term4.name} Early Payment Discount`, description: `${term4.name} Early Payment Discount`, quantity: 1, unit_price: -amt, tax_rate: 0, tax_amount: 0, total_amount: -amt, category_name: 'Discount', metadata: { discount_kind: 'early', manual_early: true, standalone: true, discount_term_id: term4.id } })]);
    logDiscountOverride(`Staff added manual ${term4.name} early payment discount line (edit)`, amt, 'Early Payment Discount', term4.id);
  };
  useEffect(() => {
    const sid = (invoice as any)?.student_id;
    if (!sid) return;
    let off = false;
    (async () => {
      try {
        const { data } = await (supabase as any).from('products').select('id, metadata').in('metadata->>discount_kind', ['early', 'sibling', 'early_2027']);
        const ids: any = {}; (data || []).forEach((r: any) => { const k = r.metadata?.discount_kind === 'early_2027' ? 'early2027' : r.metadata?.discount_kind; if (k && !ids[k]) ids[k] = r.id; });
        let sib = 0;
        if (accessMode) { const st = (await getCatalog()).students.find((x: any) => x.id === sid); sib = st && Number(st.sibling_count) >= 2 ? siblingDiscountForBranch(st.branch_id) : 0; }
        else sib = await getSiblingDiscount(sid);
        if (!off) { setDiscountProductIds(ids); setEditSiblingAmount(sib || 0); }
      } catch (e) { console.warn('edit discount setup failed', e); }
    })();
    return () => { off = true; };
  }, [(invoice as any)?.id]);
  const editLineTerm = (item: EditableItem): any => { const tid = item.metadata?.term_id; return tid ? branchTerms.find(t => t.id === tid) : undefined; };
  const editHasDiscount = (item: EditableItem, kind: 'early' | 'sibling') => editItems.some(x => x.metadata?.discount_kind === kind && x.metadata?.discount_for_item === item.id);
  const editEarlyAvailable = (item: EditableItem) => (!item.isNew && !item.metadata?.discount_kind && editLineTerm(item) && discountProductIds.early && !editHasDiscount(item, 'early')) ? earlyDiscountForBranch(earlyBranch) : 0;
  const editSiblingAvailable = (item: EditableItem) => {
    if (item.isNew || item.metadata?.discount_kind || !editLineTerm(item) || !discountProductIds.sibling || !(editSiblingAmount > 0) || editHasDiscount(item, 'sibling')) return 0;
    const t = editLineTerm(item); return siblingAmountFor(item.quantity, Number(t.total_weeks) || null, editSiblingAmount) || Math.min(SIBLING_DISCOUNT_PARTIAL, editSiblingAmount);
  };
  const syncEditSplitDiscountGroup = (list: EditableItem[], termId: string): EditableItem[] => {
    const term = branchTerms.find((entry) => entry.id === termId);
    if (!term) return list;
    const group = list.filter((item) => {
      const md = (item.metadata as any) || {};
      return !md.discount_kind && (item.category_name === 'Classes' || item.is_lesson) && md.term_id === termId;
    });
    if (!group.length || (group.length < 2 && !group.some((item) => item.metadata?.split_discount_group))) return list;
    const termWeeks = Number((term as any).total_weeks) || null;
    const combinedWeeks = group.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0), 0);
    const fullGroup = group.length > 1 && !!termWeeks && combinedWeeks >= termWeeks;
    const allocations = splitTermDiscounts(group.map((item) => ({ id: item.id, weeks: item.quantity })), {
      termWeeks,
      termStartDate: term.start_date,
      siblingAmount: editSiblingAmount,
      branch: earlyBranch,
    });
    const parentFor = (row: EditableItem) => group.find((item) => item.id === row.metadata?.discount_for_item);
    const isAutomatic = (row: EditableItem) => {
      const parent = parentFor(row);
      const kind = row.metadata?.discount_kind;
      if (!parent || !['early', 'early_2027', 'sibling'].includes(kind)) return false;
      if (row.metadata?.manual_early || row.metadata?.split_manual) return false;
      return !!row.metadata?.split_auto || Number(parent.metadata?.discount_split?.[kind] || 0) > 0;
    };
    const automaticIds = new Set(list.filter(isAutomatic).map((row) => row.id));
    const manualTotal = (kind: 'early' | 'sibling', parentId?: string) => list.reduce((sum, row) => {
      const parent = parentFor(row);
      const rowKind = row.metadata?.discount_kind;
      const kindMatches = kind === 'early' ? (rowKind === 'early' || rowKind === 'early_2027') : rowKind === 'sibling';
      if (!parent || !kindMatches || automaticIds.has(row.id)) return sum;
      if (parentId && parent.id !== parentId) return sum;
      return sum + Math.max(0, -Number(row.unit_price || 0) * Number(row.quantity || 1));
    }, 0);

    const withoutAutomatic = list.filter((row) => !automaticIds.has(row.id));
    const next: EditableItem[] = [];
    for (const row of withoutAutomatic) {
      const parent = group.find((item) => item.id === row.id);
      if (!parent) { next.push(row); continue; }
      const allocation = allocations[parent.id] || { early: 0, sibling: 0 };
      const earlyTarget = Math.max(0, allocation.early - manualTotal('early', fullGroup && parent.id !== group[0]!.id ? 'none' : (fullGroup ? undefined : parent.id)));
      const siblingTarget = Math.max(0, allocation.sibling - manualTotal('sibling', fullGroup ? undefined : parent.id));
      const earlyBase = earlyTarget > earlyDiscountForBranch(earlyBranch) && discountProductIds.early2027
        ? earlyDiscountForBranch(earlyBranch)
        : earlyTarget;
      const earlyExtra = Math.max(0, earlyTarget - earlyBase);
      const updatedParent: EditableItem = {
        ...row,
        metadata: {
          ...(row.metadata || {}),
          split_discount_group: group.length > 1,
          discount_split: { early: earlyBase, early_2027: earlyExtra, sibling: siblingTarget },
        },
      };
      next.push(updatedParent);
      const discountRow = (kind: 'early' | 'early_2027' | 'sibling', amount: number, productId?: string): EditableItem | null => {
        if (!(amount > 0) || !productId) return null;
        const label = kind === 'sibling' ? 'Sibling Discount' : kind === 'early_2027' ? '2027 Early Payment Discount' : 'Early Payment Discount';
        return {
          id: `new_split_${kind}_${parent.id}_${Date.now()}`,
          isNew: true,
          product_id: productId,
          product_name: label,
          description: label,
          quantity: 1,
          unit_price: -amount,
          tax_rate: 0,
          tax_amount: 0,
          total_amount: -amount,
          category_name: 'Discount',
          metadata: { discount_kind: kind, discount_for_item: parent.id, discount_term_id: termId, split_auto: true },
        };
      };
      const earlyRow = discountRow('early', earlyBase, discountProductIds.early);
      const extraRow = discountRow('early_2027', earlyExtra, discountProductIds.early2027);
      const siblingRow = discountRow('sibling', siblingTarget, discountProductIds.sibling);
      if (earlyRow) next.push(earlyRow);
      if (extraRow) next.push(extraRow);
      if (siblingRow) next.push(siblingRow);
    }
    return syncDiscountParents(list, next);
  };

  const addEditDiscount = (item: EditableItem, kind: 'early' | 'sibling', customAmt?: number) => {
    const t = editLineTerm(item); if (!t) return;
    const tw = Number(t.total_weeks) || null;
    const amt = kind === 'early' ? (customAmt && customAmt > 0 ? Math.round(customAmt * 100) / 100 : earlyDiscountForBranch(earlyBranch)) : editSiblingAvailable(item);
    const inRule = kind === 'early' ? earlyPaymentDiscountFor(t.start_date, item.quantity, tw, undefined, earlyBranch) > 0 : siblingAmountFor(item.quantity, tw, editSiblingAmount) > 0;
    const label = kind === 'early' ? 'Early Payment Discount' : 'Sibling Discount';
    const apply = () => setEditItems(prev => {
      const idx = prev.findIndex(x => x.id === item.id);
      const row = recalcItem({ id: `new_${kind}_${Date.now()}`, isNew: true, product_id: discountProductIds[kind]!, product_name: label, description: label, quantity: 1, unit_price: -amt, tax_rate: 0, tax_amount: 0, total_amount: -amt, category_name: 'Discount', metadata: { discount_kind: kind, discount_for_item: item.id, discount_term_id: t.id, ...(kind === 'early' ? { manual_early: true } : {}) } });
      const out = [...prev]; out.splice(idx + 1, 0, row); return out;
    });
    if (!inRule) {
      const started = t.start_date && new Date(t.start_date).setHours(0,0,0,0) < new Date().setHours(0,0,0,0);
      const reason = kind === 'early' ? (started ? 'Term already started: early payment discount applies only when paid on or before the term start date.' : 'Not a full term: early payment discount needs a full 10/12-week term.') : 'Sibling discount needs at least 4 weeks paid on this line.';
      setDiscountWarn({ reason, amount: amt, productName: item.product_name || item.description, termId: t.id, apply, logReason: `Staff forced ${kind === 'early' ? 'early payment' : 'sibling'} discount (edit): ${reason}` });
      return;
    }
    apply();
  };
  const applyEditItemDiscount = (itemId: string, type: 'percentage' | 'amount', value: number) => {
    setEditItems(prev => prev.map(item => item.id !== itemId ? item : recalcItem({ ...item, discount_type: type, discount_value: value }, prev)));
  };

  const handleDeleteDraft = async () => {
    if (!invoice) return;
    setDeletingDraft(true);
    try {
      await deleteInvoice(invoice.id);
      toast.success(`Draft ${invoice.invoice_number} deleted`);
      setDeleteDraftOpen(false);
      onInvoiceUpdated?.();
      setDialogOpen(false);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to delete draft');
    } finally { setDeletingDraft(false); }
  };

  const resolveEditItemsForSave = (source: EditableItem[]): EditableItem[] => {
    if (!invoice?.student_id) return source;
    const byTerm = new Map<string, EditableItem[]>();
    for (const item of source) {
      const md = (item.metadata as any) || {};
      if (md.discount_kind || !(item.category_name === 'Classes' || item.is_lesson || md.selected_class_slots)) continue;
      const termId = md.term_id || md.term_ids?.[0];
      if (!termId) continue;
      byTerm.set(termId, [...(byTerm.get(termId) || []), item]);
    }
    const resolved = new Map<string, { start: string; end?: string | undefined }>();
    for (const [termId, lines] of byTerm) {
      const strip = queryClient.getQueryData<StripWeek[]>(['term-week-strip', invoice.student_id, termId, invoice.id]) || [];
      const coverage = resolveSplitCoverage(strip, lines.map((item) => ({
        id: item.id,
        weeks: Number((item.metadata as any)?.weeks) || Math.ceil(Number(item.quantity) || 0),
        coverageStart: editCoverage[item.id] || (item.metadata as any)?.coverage_start || null,
        label: item.product_name || item.description,
      })));
      if (coverage.error) throw new Error(coverage.error);
      for (const item of lines) {
        if (coverage.starts[item.id]) resolved.set(item.id, { start: coverage.starts[item.id]!, end: coverage.ends[item.id] });
      }
    }
    return source.map((item) => {
      const coverage = resolved.get(item.id);
      if (!coverage) return item;
      return { ...item, metadata: { ...(item.metadata || {}), coverage_start: coverage.start, ...(coverage.end ? { coverage_end: coverage.end } : {}) } };
    });
  };

  const handleSave = async (convertOverpaymentToCredit = false) => {
    if (!invoice) return;
    let itemsToSave: EditableItem[];
    try { itemsToSave = resolveEditItemsForSave(editItems); }
    catch (error: any) { toast.error(error?.message || 'Could not resolve the class weeks'); return; }
    // Drop empty rows (no product selected) before saving
    const blankIds = new Set(itemsToSave.filter(i => !i.product_id).map(i => i.id));
    if (blankIds.size > 0) itemsToSave = itemsToSave.filter(i => !blankIds.has(i.id));
    setSaving(true);
    try {
      const originalIds = new Set(invoice.items.map(i => i.id));
      const currentIds = new Set(itemsToSave.filter(i => !i.isNew).map(i => i.id));
      const removedIds = [...originalIds].filter(id => !currentIds.has(id));

      if (removedIds.length > 0) {
        await supabase.from('entitlements').update({ is_active: false, notes: 'Deactivated - invoice item removed' }).in('source_id', removedIds).eq('source_type', 'invoice_item');
        // Clean up any grading registrations linked to removed items so re-adds aren't blocked
        await supabase.from('grading_registrations').delete().in('invoice_item_id', removedIds);
        await supabase.from('invoice_items').delete().in('id', removedIds);
      }

      for (const item of itemsToSave.filter(i => !i.isNew)) {
        const ld = (item.discount_value && item.discount_value > 0) ? { type: item.discount_type, value: item.discount_value } : undefined;
        const metadata = { ...(item.metadata || {}), ...(editingClassSlots[item.id] ? { selected_class_slots: editingClassSlots[item.id] } : {}), ...(ld ? { line_discount: ld } : { line_discount: undefined }), color_variant: item.color_variant || undefined };
        await supabase.from('invoice_items').update({ product_id: item.product_id, description: item.description, quantity: item.quantity, unit_price: item.unit_price, tax_rate: item.tax_rate, tax_amount: item.tax_amount, total_amount: item.total_amount, size_variant: item.size_variant || null, metadata, updated_at: new Date().toISOString() }).eq('id', item.id);
      }

      for (const item of itemsToSave.filter(i => i.isNew)) {
        if (!item.product_id) continue;
        const ld = (item.discount_value && item.discount_value > 0) ? { type: item.discount_type, value: item.discount_value } : undefined;
        // Preserve any metadata captured by edit-mode UI (term_id, grading_slot_id, etc.)
        const metadata = {
          ...(item.metadata || {}),
          ...(editingClassSlots[item.id] ? { selected_class_slots: editingClassSlots[item.id] } : {}),
          ...(ld ? { line_discount: ld } : {}),
          ...(item.color_variant ? { color_variant: item.color_variant } : {}),
        };
        await supabase.from('invoice_items').insert({ invoice_id: invoice.id, product_id: item.product_id, description: item.description, quantity: item.quantity, unit_price: item.unit_price, tax_rate: item.tax_rate, tax_amount: item.tax_amount, total_amount: item.total_amount, size_variant: item.size_variant || null, metadata: Object.keys(metadata).length > 0 ? metadata : null });
      }

      // Build invoice update — superadmin can change issue_date (and due_date follows)
      const invoiceUpdate: Record<string, any> = {
        notes: formData.notes || invoice.notes,
        subtotal: editTotals.subtotal,
        tax_amount: editTotals.tax,
        total_amount: editTotals.total,
        balance_due: convertOverpaymentToCredit ? Math.max(0, editTotals.balanceDue) : editTotals.balanceDue,
        updated_at: new Date().toISOString(),
      };
      let dateChanged = false;
      if (isSuperadmin && editIssueDate && editIssueDate !== (invoice.issue_date || '')) {
        const terms = invoice.payment_terms_days ?? 30;
        const newIssue = new Date(editIssueDate + 'T00:00:00');
        const newDue = new Date(newIssue);
        newDue.setDate(newDue.getDate() + terms);
        const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        invoiceUpdate["issue_date"] = editIssueDate;
        invoiceUpdate["due_date"] = toISO(newDue);
        dateChanged = true;
      }
      await supabase.from('invoices').update(loose(invoiceUpdate)).eq('id', invoice.id);
      // Status always follows the balance after an edit (never Paid with money outstanding).
      { const { error } = await (supabase as any).rpc('admin_recalc_invoice', { p_invoice_id: invoice.id }); if (error) throw new Error(error.message); }
      let creditedAmount = 0;
      if (convertOverpaymentToCredit) {
        const { data, error } = await supabase.rpc('convert_invoice_edit_overpayment_to_credit', {
          p_invoice_id: invoice.id,
          p_actor: (user?.email || null)!,
        });
        if (error) throw new Error(error.message);
        creditedAmount = Number(data || 0);
      }
      if (dateChanged) {
        try {
          await logInvoiceChange({
            invoice_id: invoice.id,
            action: 'field_updated',
            field_name: 'issue_date',
            old_value: invoice.issue_date || undefined,
            new_value: editIssueDate,
            changes: { issue_date: { old: invoice.issue_date, new: editIssueDate } },
          });
        } catch { /* non-fatal */ }
      }

      // Sync every class product for a term together. A per-line sync would replace
      // the previous line's unmarked bookings and leave only the last product booked.
      if (invoice.student_id && invoice.branch_id) {
        const termIds = new Set<string>();
        const slotsByTerm = new Map<string, string[]>();
        for (const original of invoice.items || []) {
          const md = (original.metadata as any) || {};
          const termId = md.term_id || md.term_ids?.[0];
          if (termId && md.selected_class_slots) termIds.add(termId);
        }
        for (const item of itemsToSave) {
          const md = (item.metadata as any) || {};
          const termId = md.term_id || md.term_ids?.[0];
          const isClass = item.category_name === 'Classes' || item.is_lesson || !!md.selected_class_slots;
          if (!termId || !isClass) continue;
          termIds.add(termId);
          const slots = editingClassSlots[item.id] ?? md.selected_class_slots ?? [];
          slotsByTerm.set(termId, Array.from(new Set([...(slotsByTerm.get(termId) || []), ...slots])));
        }
        for (const termId of termIds) {
          try {
            await syncInvoiceSlotBookings({
              studentId: invoice.student_id,
              branchId: invoice.branch_id,
              invoiceId: invoice.id,
              termId,
              slots: slotsByTerm.get(termId) || [],
              createdBy: user?.email || null,
            });
          } catch { console.error('Failed to update lesson bookings during invoice edit'); }
        }
      }

      // Sync grading registrations from current items (handles newly-added Grading line items)
      await syncGradingRegistrationsForInvoice(invoice.id);
      queryClient.invalidateQueries({ queryKey: ['grading-list-students'] });
      queryClient.invalidateQueries({ queryKey: ['grading-list-count'] });
      queryClient.invalidateQueries({ queryKey: ['grading-registrations'] });

      const remarks = itemsToSave.filter((i: any) => (i.remark || '').trim()).map((i: any) => ({ item_id: i.id, description: i.description, remark: i.remark.trim() }));
      if (remarks.length > 0) {
        try { await (supabase as any).from('invoice_change_logs').insert({ invoice_id: invoice.id, action: 'edit_remarks', changes: { remarks }, changed_by_email: user?.email || null }); } catch { /* history only */ }
      }
      toast.success(creditedAmount > 0
        ? `Invoice updated. ${formatCurrency(creditedAmount)} overpayment sent for superadmin approval`
        : 'Invoice updated successfully');
      setMode('view');
      loadInvoiceData();
      onInvoiceUpdated?.();
    } catch { toast.error('Failed to update invoice'); }
    finally { setSaving(false); }
  };

  const saveOrSubmitAdjustment = async (convertOverpaymentToCredit: boolean) => {
    if (!invoice) return;
    let itemsForSave: EditableItem[];
    try { itemsForSave = resolveEditItemsForSave(editItems); }
    catch (error: any) { toast.error(error?.message || 'Could not resolve the class weeks'); return; }
    const isDraftInvoice = String((invoice as any).status || '') === 'draft';
    if (isDraftInvoice && !isSuperadmin && accessMode && !user) {
      try {
        setSaving(true);
        const { error } = await (supabase as any).rpc('access_apply_draft_invoice_edit', {
          p_password: sessionStorage.getItem('access_pw_v1') || '', p_invoice_id: invoice.id,
          p_request: { editItems: itemsForSave, editTotals },
        });
        if (error) throw error;
        toast.success('Draft invoice updated');
        onInvoiceUpdated?.();
        setDialogOpen(false);
      } catch (error: any) { toast.error(`Failed: ${error.message}`); }
      finally { setSaving(false); }
      return;
    }
    if (isDraftInvoice && user) { await handleSave(convertOverpaymentToCredit); return; }
    if (!isSuperadmin && !user) {
      const pw = sessionStorage.getItem('access_pw_v1') || '';
      const orig = invoice.items || [];
      const money = (n: any) => Math.round(Number(n || 0) * 100);
      const moneyChanged = itemsForSave.length !== orig.length || itemsForSave.some((e: any) => {
        const o: any = orig.find(x => x.id === e.id);
        return !o || e.isNew || String(o.product_id) !== String(e.product_id) || (o.description || '') !== (e.description || '')
          || Number(o.quantity) !== Number(e.quantity) || money(o.unit_price) !== money(e.unit_price) || money(o.total_amount) !== money(e.total_amount);
      });
      if (!moneyChanged) {
        setSaving(true);
        try {
          const changes = invoiceDetailChanges(invoice.items, itemsForSave, editingClassSlots);
          if (changes.length) {
            const { error } = await supabase.rpc('access_invoice_limited_edit', { p_password: pw, p_invoice_id: invoice.id, p_changes: changes, p_actor: loose(null) });
            if (error) throw error;
          }
          toast.success('Invoice details saved');
          queryClient.invalidateQueries(); onInvoiceUpdated?.(); setDialogOpen(false);
        } catch (error: any) { toast.error(error?.message || 'Could not save invoice details'); }
        finally { setSaving(false); }
        return;
      }
      const reqItems = itemsForSave.map((e: any) => {
        const ld = e.discount_value && e.discount_value > 0 ? { type: e.discount_type, value: e.discount_value } : undefined;
        const md: any = { ...(e.metadata || {}), ...(editingClassSlots[e.id] ? { selected_class_slots: editingClassSlots[e.id] } : {}), ...(e.color_variant ? { color_variant: e.color_variant } : {}) };
        if (ld) md.line_discount = ld; else delete md.line_discount;
        return { ...e, metadata: Object.keys(md).length ? md : null };
      });
      try {
        setSaving(true);
        const { data: reqId, error } = await (supabase as any).rpc('access_submit_invoice_adjustment', {
          p_password: pw, p_invoice_id: invoice.id,
          p_request: { editItems: reqItems, editTotals: { ...editTotals, balanceDue: convertOverpaymentToCredit ? Math.max(0, editTotals.balanceDue) : editTotals.balanceDue }, convertOverpaymentToCredit, overpaymentAmount: convertOverpaymentToCredit ? editOverpayment : 0 },
          p_actor: null,
        });
        if (error) throw error;
        // All-branch password (Hp97533488) applies straight away; branch passwords are refused here and stay pending.
        const { error: dErr } = reqId ? await (supabase as any).rpc('access_invoice_edit_decide', { p_password: pw, p_id: reqId, p_approve: true, p_reason: null }) : { error: { message: 'All-branch' } };
        if (dErr && !/all-branch/i.test(dErr.message || '')) throw dErr;
        if (!dErr) {
          toast.success('Invoice updated');
          queryClient.invalidateQueries(); onInvoiceUpdated?.(); setDialogOpen(false);
          return;
        }
        toast.success('Changes sent to superadmin for approval');
        onInvoiceUpdated?.();
        setDialogOpen(false);
      } catch (error: any) { toast.error(`Failed: ${error.message}`); }
      finally { setSaving(false); }
      return;
    }
    if (!isSuperadmin) {
      try {
        setSaving(true);
        await submitActionRequest(invoice.id, 'adjustment', {
          editItems: itemsForSave.map((e: any) => ({ ...e, metadata: editItemMetadata(e) })),
          originalItems: invoice.items.map(i => ({ id: i.id, product_id: i.product_id, description: i.description, quantity: i.quantity, unit_price: i.unit_price, total_amount: i.total_amount, size_variant: i.size_variant })),
          originalTotal: invoice.total_amount,
          editTotals: {
            ...editTotals,
            balanceDue: convertOverpaymentToCredit ? Math.max(0, editTotals.balanceDue) : editTotals.balanceDue,
          },
          convertOverpaymentToCredit,
          overpaymentAmount: convertOverpaymentToCredit ? editOverpayment : 0,
        }, invoice.invoice_number, invoice.student_name || '', user?.email || '');
        toast.success('Adjustment request submitted for superadmin approval');
        setMode('view');
      } catch (error: any) { toast.error(`Failed: ${error.message}`); }
      finally { setSaving(false); }
    } else { await handleSave(convertOverpaymentToCredit); }
  };

  const [rescan, setRescan] = useState<Record<string, { busy?: boolean | undefined; status?: string | undefined; amount?: number | null | undefined; applying?: boolean | undefined; shared?: boolean | undefined; note?: string | null | undefined }>>({});
  const handleRescanPayment = async (paymentId: string) => {
    setRescan(r => ({ ...r, [paymentId]: { busy: true } }));
    const { data, error } = await supabase.functions.invoke('scan-payment-proof', { body: { rescan_payment_id: paymentId } });
    if (error || !data) { toast.error('Could not rescan the proof'); setRescan(r => ({ ...r, [paymentId]: {} })); return; }
    const payment = payments.find(p => p.id === paymentId);
    const shared = data.shared === true || Number(data.group_size || 0) > 1;
    const note = payment && shared ? sharedTransferNote({
      ...payment,
      proof_scan_amount: data.amount,
      proof_scan_details: {
        ...payment.proof_scan_details,
        group_size: data.group_size,
        group_total: data.group_total,
        shared_allocations: data.shared_allocations,
      },
    }) : null;
    setRescan(r => ({ ...r, [paymentId]: { status: data.status, amount: data.amount, shared, note } }));
  };
  const handleApplyScannedAmount = async (paymentId: string) => {
    const payment = payments.find(p => p.id === paymentId);
    if (payment && !canApplyScannedPaymentAmount(payment, rescan[paymentId]?.shared)) {
      toast.error('This proof is shared across invoices. Keep each invoice’s allocated amount.');
      return;
    }
    setRescan(r => ({ ...r, [paymentId]: { ...r[paymentId], applying: true } }));
    const { data, error } = await (supabase as any).rpc('apply_scanned_payment_amount', { p_password: sessionStorage.getItem('access_pw_v1') || '', p_payment_id: paymentId });
    if (error) { toast.error(error.message); setRescan(r => ({ ...r, [paymentId]: { ...r[paymentId], applying: false } })); return; }
    toast.success(data === 'requested' ? 'Amount change sent to superadmin for approval' : 'Payment amount updated');
    setRescan(r => ({ ...r, [paymentId]: {} }));
    loadInvoiceData(); onInvoiceUpdated?.();
  };

  const saveEditCoverage = async () => {
    const entries = Object.entries(editCoverage).filter(([id, v]) => v && !String(id).startsWith('new_') && (editItems.find(i => i.id === id) as any)?.metadata?.coverage_start !== v);
    for (const [id, v] of entries) {
      const { error } = await (supabase as any).rpc('access_invoice_set_coverage', { p_password: sessionStorage.getItem('access_pw_v1') || '', p_item_id: id, p_start: v, p_actor: user?.email || null });
      if (error) throw error;
    }
    if (entries.length) { setEditCoverage({}); queryClient.invalidateQueries({ queryKey: ['term-week-strip'] }); }
    return entries.length;
  };

  const handleSaveWithApproval = async () => {
    if (!invoice) return;
    try { await saveEditCoverage(); } catch (e: any) { toast.error(e?.message || 'Could not save the weeks covered'); return; }
    if (detailsOnly) {
      setSaving(true);
      try {
        const changes = invoiceDetailChanges(invoice.items, editItems, editingClassSlots);
        if (changes.length) {
          const { error } = await supabase.rpc('access_invoice_limited_edit', {
            p_password: sessionStorage.getItem('access_pw_v1') || '',
            p_invoice_id: invoice.id,
            p_changes: changes,
            p_actor: (user?.email || null)!,
          });
          if (error) throw error;
        }
        toast.success('Invoice details saved');
        queryClient.invalidateQueries();
        onInvoiceUpdated?.();
        setDialogOpen(false);
      } catch (error: any) { toast.error(error?.message || 'Could not save invoice details'); }
      finally { setSaving(false); }
      return;
    }
    if (editOverpayment > 0) {
      setOverpaymentCreditPromptOpen(true);
      return;
    }
    await saveOrSubmitAdjustment(false);
  };

  // Cancel & Refund
  const handleCancelInvoice = async () => {
    if (!invoice) return;
    const paid = Number(invoice.amount_paid || 0) > 0;
    if (!isSuperadmin && paid && !cancelReason.trim()) { toast.error('Enter a reason'); return; }
    if (!isSuperadmin && paid && !cancelRefundChoice) { toast.error('Choose refund as student credits or no refund'); return; }
    try {
      setIsCancelling(true);
      if (isSuperadmin) {
        await cancelInvoice(invoice.id);
        toast.success('Invoice cancelled and payments refunded as student credits');
        setCancelDialogOpen(false); loadInvoiceData(); onInvoiceUpdated?.();
      } else {
        await submitActionRequest(invoice.id, 'cancellation', {
          reason: cancelReason,
          requested_refund_choice: paid ? cancelRefundChoice : null,
        }, invoice.invoice_number, invoice.student_name || '', user?.email || '');
        toast.success('Cancellation request submitted for superadmin approval');
        setCancelDialogOpen(false);
      }
    } catch (error: any) { toast.error(`Failed: ${error.message}`); }
    finally { setIsCancelling(false); }
  };

  // Line-item refund
  const handleRefundItem = async () => {
    if (!refundItemId || !invoice) return;
    try {
      setIsRefunding(true);
      if (isSuperadmin) {
        await refundLineItem(refundItemId, refundReason);
        toast.success('Item refunded and credit issued');
      } else {
        await submitRefundRequest(invoice.id, refundItemId, refundReason, invoice.invoice_number, invoice.student_name || '', user?.email || '');
        toast.success('Refund request submitted for superadmin approval');
      }
      setRefundItemId(null); setRefundReason('');
      loadInvoiceData(); onInvoiceUpdated?.();
    } catch (error: any) { toast.error(`Failed: ${error.message}`); }
    finally { setIsRefunding(false); }
  };

  // Payment deletion
  const handleSubmitDeleteRequest = async () => {
    if (!paymentToDelete) return;
    try {
      setIsSubmittingDelete(true);
      await createDeletionRequest(paymentToDelete.id, deleteReason || undefined);
      toast.success('Deletion request submitted for superadmin approval');
      setDeleteDialogOpen(false); setPaymentToDelete(null); setDeleteReason('');
    } catch { toast.error('Failed to submit deletion request'); }
    finally { setIsSubmittingDelete(false); }
  };

  // ─── Status helpers ────────────────────────────────────────────
  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'paid': case 'verified': return 'bg-green-100 text-green-800 border-green-200';
      case 'unpaid': case 'draft': return 'bg-red-100 text-red-800 border-red-200';
      case 'partial': case 'partially_paid': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      default: return '';
    }
  };
  const getDisplayStatus = (status: string) => {
    if (status === 'draft') return 'Unpaid';
    if (status === 'partially_paid') return 'Partially Paid';
    if (status === 'verified') return 'Verified';
    return status.charAt(0).toUpperCase() + status.slice(1);
  };
  const formatDateLocal = (dateString?: string) => dateString ? formatDate(dateString) : '-';

  // Render class slot badges
  const renderClassSlotBadges = (classSlots: string[]) => (
    <div className="flex flex-wrap gap-1 items-center">
      <span className="text-xs font-medium text-muted-foreground mr-1">Selected Dates:</span>
      {classSlots.map(slot => {
        const [ttId, datePart] = slot.split('_');
        if (!datePart) return null;
        try {
          const tt = timetableTimeMap[ttId!];
          const date = parseISO(datePart);
          return (
            <Badge key={slot} variant="secondary" className="text-[10px] px-1.5 py-0.5 flex flex-col items-center leading-tight">
              <span>{format(date, 'EEE d MMM')}</span>
              {tt?.start_time && tt?.end_time && <span className="text-muted-foreground">{tt.start_time.slice(0, 5)}-{tt.end_time.slice(0, 5)}</span>}
            </Badge>
          );
        } catch { return null; }
      }).filter(Boolean)}
    </div>
  );

  // ─── RENDER ────────────────────────────────────────────────────
  // Loading state for view/edit
  if (!isCreateMode && loading) {
    return (
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[95vw] md:max-w-4xl max-h-[90vh] overflow-y-auto top-[5%] translate-y-0">
          <div className="flex items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!isCreateMode && !invoice) {
    return (
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[95vw] md:max-w-4xl">
          <DialogHeader><DialogTitle>Invoice Not Found</DialogTitle></DialogHeader>
        </DialogContent>
      </Dialog>
    );
  }

  const dialogContent = (
    <DialogContent ref={(el) => { dialogContentRef.current = el as HTMLDivElement | null; setDialogContentEl(el); }} className="w-[98vw] sm:w-[95vw] max-w-[1400px] max-h-[95vh] sm:h-[96vh] sm:max-h-[96vh] min-h-[60vh] overflow-y-auto p-3 sm:p-6 top-[2%] translate-y-0 flex flex-col">
      {/* ─── HEADER ─── */}
      <DialogHeader className="pb-2">
        {isCreateMode ? (
          <DialogTitle className="text-base md:text-lg">Create New Invoice</DialogTitle>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="min-w-0">
              <DialogTitle className="text-base md:text-lg">Invoice {invoice!.invoice_number}</DialogTitle>
              <DialogDescription className="text-xs md:text-sm truncate">
                {invoice!.student_name} · {formatDate(invoice!.issue_date)}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant="outline" className={cn(getStatusBadgeClass(invoice!.status), "text-xs")}>{getDisplayStatus(invoice!.status)}</Badge>
              <InvoiceChangeLogDialog invoiceId={invoice!.id} invoiceNumber={invoice!.invoice_number} trigger={
                <Button variant="outline" size="sm" className="h-7 text-xs px-2"><History className="h-3.5 w-3.5 sm:mr-1" /><span className="hidden sm:inline">History</span></Button>
              } />
              {mode === 'view' && !isCancelled ? (
                <>
                  {!isVerifiedLocked && (
                    <Button variant="outline" size="sm" className="h-7 text-xs px-2" onClick={() => setMode('edit')}>
                      <Wrench className="h-3.5 w-3.5 sm:mr-1" /><span className="hidden sm:inline">Adjustments</span>
                    </Button>
                  )}
                  {isDraftDeletable ? (
                    <Button variant="destructive" size="sm" className="h-7 text-xs px-2" onClick={() => setDeleteDraftOpen(true)}>
                      <Trash2 className="h-3.5 w-3.5 sm:mr-1" /><span className="hidden sm:inline">Delete</span>
                    </Button>
                  ) : !isVerifiedLocked && (['paid', 'partial', 'partially_paid', 'draft'] as string[]).includes(invoice!.status) && (
                    <Button variant="destructive" size="sm" className="h-7 text-xs px-2" disabled={!!pendingReq.cancel_pending} onClick={() => { setCancelReason(''); setCancelRefundChoice(null); setCancelDialogOpen(true); }}>
                      <Ban className="h-3.5 w-3.5 sm:mr-1" /><span className="hidden sm:inline">{pendingReq.cancel_pending ? 'Pending approval' : isSuperadmin ? 'Cancel & Refund' : 'Request cancellation'}</span>
                    </Button>
                  )}
                  {isVerifiedLocked && (
                    <span className="text-[10px] text-muted-foreground">Locked — refund lines as credit</span>
                  )}
                </>
              ) : mode === 'edit' ? (
                <Button variant="outline" size="sm" className="h-7 text-xs px-2" onClick={() => detailsOnly ? setDialogOpen(false) : setMode('view')}>
                  <X className="h-3.5 w-3.5 sm:mr-1" /><span className="hidden sm:inline">Cancel</span>
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </DialogHeader>

      {isSuperadmin && isCreateMode && (
        <AddProductDialog
          trigger={<button ref={addProductTriggerRef} type="button" className="hidden" aria-hidden />}
          onProductAdded={() => { loadProducts(); }}
        />
      )}

      {/* ─── CREATE MODE FORM ─── */}
      {isCreateMode && (
        <form onSubmit={handleSubmit} className="space-y-3 md:space-y-6">
          {/* Invoice Details */}
          <div className="space-y-2 md:space-y-4">
            <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-4", isSuperadmin ? "md:grid-cols-3" : "md:grid-cols-2")}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Label className="text-xs md:text-sm">Branch</Label>
                  {lockedBranchId && <Badge variant="secondary" className="text-[10px]">Locked</Badge>}
                </div>
                {branches.length === 0 && lockedBranchId ? (
                  <Input value="Loading branch..." disabled className="h-8 md:h-10 text-xs md:text-sm" />
                ) : (
                  <Select value={formData.branch_id} onValueChange={(value) => handleInputChange('branch_id', value)} disabled={!!lockedBranchId}>
                    <SelectTrigger className="h-8 md:h-10 text-xs md:text-sm"><SelectValue placeholder="Select branch" /></SelectTrigger>
                    <SelectContent>{availableBranches.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
                  </Select>
                )}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Label className="text-xs md:text-sm">Student</Label>
                  <Select value={studentStatusFilter} onValueChange={(v) => setStudentStatusFilter(v as any)}>
                    <SelectTrigger className="h-5 w-16 text-[10px] border-0 bg-muted/50 px-1"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="trial">Trial</SelectItem><SelectItem value="all">All</SelectItem></SelectContent>
                  </Select>
                </div>
                <StudentSearchSelect students={filteredStudents} value={formData.student_id} container={dialogContentEl} loading={students.length === 0} onValueChange={(value) => {
                  handleInputChange('student_id', value);
                  const student = students.find(s => s.id === value);
                  if (student?.branch_id && !formData.branch_id) handleInputChange('branch_id', student.branch_id);
                }} />
              </div>
              {isSuperadmin && (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Label className="text-xs md:text-sm">Invoice Date</Label>
                    <Badge variant="secondary" className="text-[10px]">Superadmin</Badge>
                  </div>
                  <DatePicker
                    selected={formData.issue_date ? new Date(formData.issue_date + 'T00:00:00') : undefined}
                    onSelect={(d) => {
                      if (!d) return;
                      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                      setFormData(prev => ({ ...prev, issue_date: iso }));
                    }}
                    className="h-8 md:h-10 text-xs md:text-sm"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Invoice Items */}
          {canShareBranches && formData.branch_id && items.some(it => categories.find(c => c.id === products.find(p => p.id === it.product_id)?.category_id)?.name === 'Classes') && (
            <div className="rounded-md border p-2 text-xs">
              <div className="font-medium">Class lessons also valid at</div>
              <p className="mb-1 text-[11px] text-muted-foreground">One pool of lessons usable at any ticked branch. Payment stays at the student's home branch.</p>
              <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
                {branches.filter(b => b.id !== formData.branch_id && !['Competition', 'Headquarters', 'Centralised Grading'].includes(b.name)).map(b => (
                  <label key={b.id} className="flex items-center gap-1.5">
                    <input type="checkbox" className="h-3.5 w-3.5 accent-primary" checked={sharedBranchIds.includes(b.id)}
                      onChange={(e) => setSharedBranchIds(prev => e.target.checked ? [...prev, b.id] : prev.filter(x => x !== b.id))} />
                    {b.name}
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-2 md:space-y-4">
            <h3 className="text-sm md:text-lg font-medium">Invoice Items</h3>

            {/* Mobile cards */}
            <div className="md:hidden space-y-2">
              {items.map((item, index) => {
                const itemProduct = products.find(p => p.id === item.product_id);
                const itemCategory = categories.find(c => c.id === itemProduct?.category_id);
                return (
                  <div key={index} className="border rounded-md p-2 space-y-1 text-xs">
                    <div className="flex items-start justify-between gap-1">
                      <div className="min-w-0 flex-1"><span className="text-muted-foreground">{itemCategory?.name || '-'} · </span><span className="font-medium">{item.product_name}</span></div>
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeItem(index)} className="h-6 w-6 shrink-0 text-destructive hover:text-destructive"><Trash2 className="h-3 w-3" /></Button>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1"><span className="text-muted-foreground">Qty:</span><Input type="number" min="1" value={item.quantity || ''} onChange={(e) => updateItemQuantity(index, e.target.value)} onBlur={() => finalizeItemQuantity(index)} className="w-12 h-6 text-xs px-1" /></div>
                      <div className="flex items-center gap-1"><span className="text-muted-foreground">Price:</span><Input type="number" min="0" step="0.01" value={item.unit_price || ''} onChange={(e) => updateItemPrice(index, e.target.value)} onBlur={() => finalizeItemPrice(index)} className="w-16 h-6 text-xs px-1" /></div>
                      <div className="flex items-center gap-1"><span className="text-muted-foreground">Disc:</span><LineDiscountPopover discountType={manualOf(item).type} discountValue={manualOf(item).value} onChange={(type, value) => updateItemDiscount(index, type, value)} siblingAvailable={siblingAvailableFor(item)} earlyAvailable={earlyAvailableFor(item)} onAddSibling={() => setLineExtra(index, 'sibling', true)} onAddEarly={(a) => setLineExtra(index, 'early', true, a)} /></div>
                      <span className="font-medium ml-auto">${lineGrossLessManual(item).toFixed(2)}</span>
                    </div>
                    {(item.size_variant || item.term_name || item.grading_slot_title) && (
                      <div className="text-muted-foreground flex gap-2 flex-wrap">
                        {item.size_variant && <span>Size: {item.size_variant}</span>}
                        {item.term_name && <span>Term: {item.term_name}</span>}
                        {item.grading_slot_title && <span>Slot: {item.grading_slot_title}</span>}
                      </div>
                    )}
                    {discountRows(item).map(d => (
                      <div key={d.kind} className="flex items-center justify-between border-t pt-1">
                        <span><span className="text-muted-foreground">Discount · </span>{d.label}</span>
                        <span className="flex items-center gap-1 text-destructive font-medium">-${d.amt.toFixed(2)}<Button type="button" variant="ghost" size="icon" aria-label={`Remove ${d.label}`} onClick={() => setLineExtra(index, d.kind, false)} className="h-6 w-6 text-destructive"><Trash2 className="h-3 w-3" /></Button></span>
                      </div>
                    ))}
                  </div>
                );
              })}

              {/* Mobile Add Item Card */}
              <div className="border rounded-md p-2 space-y-2 bg-muted/30 text-xs">
                <div className="grid grid-cols-2 gap-1.5">
                  <Select value={newItem.category_id || '__all__'} onValueChange={(val) => handleCategoryChange(val === '__all__' ? '' : val)}>
                    <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Category" /></SelectTrigger>
                    <SelectContent><SelectItem value="__all__">All Categories</SelectItem>{categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <ProductSearchSelect products={filteredProducts} value={newItem.product_id} onValueChange={handleProductChangeCreate} outOfCriteriaIds={outOfCriteriaProductIds} container={dialogContentEl} onAddNew={isSuperadmin && isCreateMode ? () => addProductTriggerRef.current?.click() : undefined} />
                </div>
                <div className="grid grid-cols-3 gap-1.5 items-end">
                  <div><Label className="text-[10px] text-muted-foreground">Qty</Label><Input type="number" min="1" value={newItem.quantity || ''} onChange={(e) => handleNewItemChange('quantity', e.target.value === '' ? 0 : (parseInt(e.target.value) || 0))} onBlur={() => { if (newItem.quantity < 1) handleNewItemChange('quantity', 1); }} className="h-7 text-xs px-1" /></div>
                  <div><Label className="text-[10px] text-muted-foreground">Price</Label><Input type="number" min="0" step="0.01" value={newItem.unit_price || ''} onChange={(e) => { const p = parseFloat(e.target.value); handleNewItemChange('unit_price', e.target.value === '' ? 0 : (isNaN(p) ? 0 : p)); }} disabled={selectedProduct && selectedProduct.base_price > 0} className={`h-7 text-xs px-1 ${selectedProduct && selectedProduct.base_price > 0 ? 'bg-muted text-muted-foreground' : ''}`} /></div>
                  <Button type="button" onClick={addItem} size="sm" className="h-7 text-xs" disabled={!newItem.product_id}><Plus className="h-3 w-3 mr-1" /> Add</Button>
                </div>
                {(sizeOptions.length > 0 || showSizeInput || colorOptions.length > 0 || selectedCategory?.name === 'Classes' || newItem.category_id === GRADING_CATEGORY_ID) && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {sizeOptions.length > 0 ? (
                      <Select value={newItem.size_variant} onValueChange={(v) => handleNewItemChange('size_variant', v)}><SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Size" /></SelectTrigger><SelectContent>{sizeOptions.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
                    ) : showSizeInput ? <Input type="text" value={newItem.size_variant} onChange={(e) => handleNewItemChange('size_variant', e.target.value)} placeholder="Size" className="h-7 text-xs px-1" /> : <div />}
                    {colorOptions.length > 0 ? (
                      <Select value={newItem.color_variant} onValueChange={(v) => handleNewItemChange('color_variant', v)}><SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Color" /></SelectTrigger><SelectContent>{colorOptions.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
                    ) : <div />}
                    {selectedCategory?.name === 'Classes' && branchTerms.length > 0 ? (
                      <Select value={newItem.term_id} onValueChange={(v) => handleNewItemChange('term_id', v)} disabled={termLoading}><SelectTrigger className={`h-7 text-xs ${termError ? 'border-destructive' : ''}`}><SelectValue placeholder={termLoading ? "..." : "Term"} /></SelectTrigger><SelectContent>{branchTerms.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select>
                    ) : newItem.category_id === GRADING_CATEGORY_ID && getFilteredGradingSlots().length > 0 ? (
                      <Select value={newItem.grading_slot_id} onValueChange={(v) => handleNewItemChange('grading_slot_id', v)} disabled={gradingSlotsLoading}><SelectTrigger className="h-7 text-xs"><SelectValue placeholder={gradingSlotsLoading ? "..." : "Slot"} /></SelectTrigger><SelectContent>{getFilteredGradingSlots().map(s => <SelectItem key={s.id} value={s.id}>{s.title || `${s.branch_name} - ${formatDate(new Date(s.grading_date))}`}</SelectItem>)}</SelectContent></Select>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <Table className="text-xs min-w-[900px]">
                <TableHeader><TableRow>
                  <TableHead className="px-2">Category</TableHead><TableHead className="px-2">Product</TableHead><TableHead className="px-2 w-12">Qty</TableHead><TableHead className="px-2 w-16">Price</TableHead><TableHead className="px-2 w-14">Disc</TableHead><TableHead className="px-2 w-14">Size</TableHead><TableHead className="px-2 w-14">Color</TableHead><TableHead className="px-2">Term/Slot</TableHead><TableHead className="px-2 w-16 text-right">Total</TableHead><TableHead className="px-1 w-9"></TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {items.map((item, index) => {
                    const ip = products.find(p => p.id === item.product_id);
                    const ic = categories.find(c => c.id === ip?.category_id);
                    return ([
                      <TableRow key={index}>
                        <TableCell className="px-2 text-muted-foreground">{ic?.name || '-'}</TableCell>
                        <TableCell className="px-2 font-medium">{item.product_name}</TableCell>
                        <TableCell className="px-2"><Input type="number" min="1" value={item.quantity || ''} onChange={(e) => updateItemQuantity(index, e.target.value)} onBlur={() => finalizeItemQuantity(index)} className="w-12 h-7 text-xs px-1" /></TableCell>
                        <TableCell className="px-2"><Input type="number" min="0" step="0.01" value={item.unit_price || ''} onChange={(e) => updateItemPrice(index, e.target.value)} onBlur={() => finalizeItemPrice(index)} className="w-14 h-7 text-xs px-1" /></TableCell>
                        <TableCell className="px-2"><LineDiscountPopover discountType={manualOf(item).type} discountValue={manualOf(item).value} onChange={(type, value) => updateItemDiscount(index, type, value)} siblingAvailable={siblingAvailableFor(item)} earlyAvailable={earlyAvailableFor(item)} onAddSibling={() => setLineExtra(index, 'sibling', true)} onAddEarly={(a) => setLineExtra(index, 'early', true, a)} /></TableCell>
                        {(['size_variant', 'color_variant'] as const).map(f => {
                          const le = leByProduct[item.product_id];
                          const opts = le ? (f === 'size_variant' ? le.sizes : le.designs) : [];
                          return <TableCell key={f} className="px-2">{opts.length > 0 ? (
                            <Select value={(item as any)[f] || ''} onValueChange={(v) => setItems(prev => prev.map((it, i) => {
                              if (i !== index) return it;
                              const u: any = { ...it, [f]: v };
                              const o = [u.color_variant, u.size_variant].filter(Boolean).join(' / ');
                              u.description = `Limited Edition - ${le!.name}${o ? ` (${o})` : ''}`;
                              return u;
                            }))}>
                              <SelectTrigger className="h-7 w-16 text-xs"><SelectValue placeholder={f === 'size_variant' ? 'Size' : 'Color'} /></SelectTrigger>
                              <SelectContent>{opts.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                            </Select>
                          ) : ((item as any)[f] || '-')}</TableCell>;
                        })}
                        <TableCell className="px-2">{item.term_name || item.grading_slot_title || '-'}</TableCell>
                        <TableCell className="px-2 font-medium text-right">${lineGrossLessManual(item).toFixed(2)}</TableCell>
                        <TableCell className="px-1"><Button type="button" variant="ghost" size="icon" onClick={() => removeItem(index)} className="h-7 w-7 text-destructive hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button></TableCell>
                      </TableRow>,
                      ...discountRows(item).map(d => (
                        <TableRow key={`${index}-${d.kind}`} className="bg-muted/20">
                          <TableCell className="px-2 text-muted-foreground">Discount</TableCell>
                          <TableCell className="px-2 font-medium" colSpan={6}>{d.label}<span className="text-muted-foreground font-normal"> · for {item.product_name}</span></TableCell>
                          <TableCell className="px-2">{item.term_name || '-'}</TableCell>
                          <TableCell className="px-2 font-medium text-right text-destructive">-${d.amt.toFixed(2)}</TableCell>
                          <TableCell className="px-1"><Button type="button" variant="ghost" size="icon" aria-label={`Remove ${d.label}`} onClick={() => setLineExtra(index, d.kind, false)} className="h-7 w-7 text-destructive hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button></TableCell>
                        </TableRow>
                      ))]
                    );
                  })}
                  <TableRow className="bg-muted/30">
                    <TableCell className="px-2"><Select value={newItem.category_id || '__all__'} onValueChange={(val) => handleCategoryChange(val === '__all__' ? '' : val)}><SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Category" /></SelectTrigger><SelectContent><SelectItem value="__all__">All Categories</SelectItem>{categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></TableCell>
                    <TableCell className="px-2"><ProductSearchSelect products={filteredProducts} value={newItem.product_id} onValueChange={handleProductChangeCreate} outOfCriteriaIds={outOfCriteriaProductIds} container={dialogContentEl} onAddNew={isSuperadmin && isCreateMode ? () => addProductTriggerRef.current?.click() : undefined} /></TableCell>
                    <TableCell className="px-2"><Input type="number" min="1" value={newItem.quantity || ''} onChange={(e) => handleNewItemChange('quantity', e.target.value === '' ? 0 : (parseInt(e.target.value) || 0))} onBlur={() => { if (newItem.quantity < 1) handleNewItemChange('quantity', 1); }} className="w-12 h-7 text-xs px-1" /></TableCell>
                    <TableCell className="px-2"><Input type="number" min="0" step="0.01" value={newItem.unit_price || ''} onChange={(e) => { const p = parseFloat(e.target.value); handleNewItemChange('unit_price', e.target.value === '' ? 0 : (isNaN(p) ? 0 : p)); }} disabled={selectedProduct && selectedProduct.base_price > 0} className={`w-14 h-7 text-xs px-1 ${selectedProduct && selectedProduct.base_price > 0 ? 'bg-muted text-muted-foreground cursor-not-allowed' : ''}`} /></TableCell>
                    <TableCell className="px-2"><span className="text-muted-foreground">-</span></TableCell>
                    <TableCell className="px-2">{sizeOptions.length > 0 ? <Select value={newItem.size_variant} onValueChange={(v) => handleNewItemChange('size_variant', v)}><SelectTrigger className="h-7 text-xs w-16"><SelectValue placeholder="Size" /></SelectTrigger><SelectContent>{sizeOptions.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select> : showSizeInput ? <Input type="text" value={newItem.size_variant} onChange={(e) => handleNewItemChange('size_variant', e.target.value)} placeholder="Size" className="h-7 text-xs w-16 px-1" /> : <span className="text-muted-foreground">-</span>}</TableCell>
                    <TableCell className="px-2">{colorOptions.length > 0 ? <Select value={newItem.color_variant} onValueChange={(v) => handleNewItemChange('color_variant', v)}><SelectTrigger className="h-7 text-xs w-16"><SelectValue placeholder="Color" /></SelectTrigger><SelectContent>{colorOptions.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select> : <span className="text-muted-foreground">-</span>}</TableCell>
                    <TableCell className="px-2">{selectedCategory?.name === 'Classes' ? (branchTerms.length > 0 ? <Select value={newItem.term_id} onValueChange={(v) => handleNewItemChange('term_id', v)} disabled={termLoading}><SelectTrigger className={`h-7 text-xs ${termError ? 'border-destructive' : ''}`}><SelectValue placeholder={termLoading ? "..." : "Term"} /></SelectTrigger><SelectContent>{branchTerms.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select> : <span className="text-muted-foreground text-xs">No terms</span>) : newItem.category_id === GRADING_CATEGORY_ID ? (getFilteredGradingSlots().length > 0 ? <Select value={newItem.grading_slot_id} onValueChange={(v) => handleNewItemChange('grading_slot_id', v)} disabled={gradingSlotsLoading}><SelectTrigger className="h-7 text-xs"><SelectValue placeholder={gradingSlotsLoading ? "..." : "Slot"} /></SelectTrigger><SelectContent>{getFilteredGradingSlots().map(s => <SelectItem key={s.id} value={s.id}>{s.title || `${s.branch_name} - ${formatDate(new Date(s.grading_date))}`}</SelectItem>)}</SelectContent></Select> : <span className="text-muted-foreground text-[10px] leading-tight block">No grading slots — create one in Sales → Grading</span>) : <span className="text-muted-foreground">-</span>}</TableCell>
                    <TableCell className="px-2 text-muted-foreground">-</TableCell>
                    <TableCell className="px-1"><Button type="button" onClick={addItem} size="icon" className="h-7 w-7" disabled={!newItem.product_id || (newItem.category_id === GRADING_CATEGORY_ID && getFilteredGradingSlots().length === 0)}><Plus className="h-3.5 w-3.5" /></Button></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            {termError && selectedCategory?.name === 'Classes' && <p className="text-xs text-destructive">{termError}</p>}

            {/* Class Schedule Selector */}
            {selectedCategory?.name === 'Classes' && newItem.term_id && formData.branch_id && (
              <div className="space-y-1 md:space-y-2">
                {formData.student_id && (
                  <div className="space-y-1">
                    <h4 className="text-xs md:text-sm font-medium">Weeks this payment covers</h4>
                    <TermWeekStrip
                      studentId={formData.student_id}
                      termId={newItem.term_id}
                      weeks={newItem.quantity}
                      value={newCoverageStart}
                      onChange={setNewCoverageStart}
                      splitLineId="new"
                      splitLines={items.filter((line) => line.term_id === newItem.term_id).map((line, index) => ({
                        id: `saved-${index}`,
                        weeks: line.quantity,
                        coverageStart: line.coverage_start,
                        label: line.product_name,
                      }))}
                    />
                  </div>
                )}
                <h4 className="text-xs md:text-sm font-medium">Select Class Schedule</h4>
                <ClassScheduleSelector branchId={formData.branch_id} studentAge={studentAge} selectedSlots={selectedClassSlots} onSlotsChange={setSelectedClassSlots} term={branchTerms.find(t => t.id === newItem.term_id)!} allowedClassTypes={selectedProduct?.allowed_class_types} allowedDays={selectedProduct?.lesson_days} lessonsPerWeek={selectedProduct?.lessons_per_week} studentAllowedClassTypes={studentAllowedClassTypes} classesLoader={accessMode ? async () => (await getCatalog()).timetables.filter((t: any) => t.branch_id === formData.branch_id) : undefined} />
              </div>
            )}

            {/* Totals */}
            {items.length > 0 && (
              <div className="flex justify-end">
                <div className="w-full md:w-64 space-y-1 md:space-y-2 text-xs md:text-sm">
                  <div className="flex justify-between items-center">
                    <span>Tax Mode:</span>
                    <Select value={isInclusive ? 'included' : 'excluded'} onValueChange={(val) => { taxManuallySet.current = true; setTaxIncluded(val === 'included'); }}>
                      <SelectTrigger className="h-7 w-[120px] text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="included">Tax Included</SelectItem><SelectItem value="excluded">Tax Excluded</SelectItem></SelectContent>
                    </Select>
                  </div>
                  {term4 && discountProductIds.early && (
                    <div className="flex justify-between items-center gap-1">
                      <span>{term4.name} early discount <span className="text-[10px] text-muted-foreground">(manual)</span>:</span>
                      <span className="flex items-center gap-1">-$<Input type="number" min="0" step="0.01" aria-label="Standalone Term 4 early payment discount" value={standaloneEarly ?? ''} onChange={(e) => { const v = parseFloat(e.target.value); setStandaloneEarly(v > 0 ? Math.round(v * 100) / 100 : null); }} onBlur={() => { if (standaloneEarly) logDiscountOverride(`Staff added manual ${term4.name} early payment discount line`, standaloneEarly, 'Early Payment Discount', term4.id); }} placeholder="0.00" className="h-7 w-20 text-xs" /></span>
                    </div>
                  )}
                  {bundleDiscount.amount > 0 && <div className="flex justify-between text-green-600"><span>Bundle Discount:</span><span>-${bundleDiscount.amount.toFixed(2)}</span></div>}
                  {items.some(item => sgMembershipIncluded(products.find(p => p.id === item.product_id)?.metadata, branches.find(b => b.id === formData.branch_id)?.country)) && <p className="text-[11px] text-muted-foreground">Membership prices include GST, regardless of the tax mode for other items.</p>}
                  <div className="flex justify-between"><span>Subtotal:</span><span>${subtotal.toFixed(2)}</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>Tax ({taxRate}%{isInclusive ? ' incl.' : ''}):</span><span>${taxAmount.toFixed(2)}</span></div>
                  <div className="flex justify-between font-bold text-sm md:text-lg border-t pt-1 md:pt-2"><span>Total:</span><span>${total.toFixed(2)}</span></div>
                </div>
              </div>
            )}

            {items.length > 0 && (
              <div className="border rounded-md p-2 md:p-3 space-y-2 bg-muted/30">
                <div className="flex items-center justify-between">
                  <Label htmlFor="record-payment-toggle" className="text-xs md:text-sm font-medium">Record payment now</Label>
                  <Switch id="record-payment-toggle" checked={recordPayment} onCheckedChange={setRecordPayment} />
                </div>
                {recordPayment && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Amount</Label>
                        <Input type="number" step="0.01" min="0" value={payAmount} onChange={(e) => { setPayAmountTouched(true); setPayAmount(e.target.value); }} className="h-7 text-xs" />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Payment Date</Label>
                        <Input type="date" value={payDate} onChange={(e) => { setPayDate(e.target.value); setPayDateTouched(true); }} className="h-7 text-xs" />
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Method</Label>
                        <Select value={payMethod} onValueChange={(v) => { setPayMethod(v as any); if (v === 'credit') { setPayAmountTouched(true); setPayAmount(creditCap.toFixed(2)); } }}>
                          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {payMethods.map(m => <SelectItem key={m.value} value={m.value} className="text-xs">{m.label}</SelectItem>)}
                            {createCreditBalance > 0.004 && <SelectItem value="credit" className="text-xs">Student credit (${createCreditBalance.toFixed(2)} available)</SelectItem>}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-[10px] text-muted-foreground">Reference (optional)</Label>
                        <Input value={payReference} onChange={(e) => setPayReference(e.target.value)} className="h-7 text-xs" />
                      </div>
                    </div>
                    {payMethod === 'credit' ? (
                      <p className="text-xs text-muted-foreground">Credit after payment: ${Math.max(0, createCreditBalance - (parseFloat(payAmount) || 0)).toFixed(2)}</p>
                    ) : <ProofOfPaymentUpload
                      value={payProofFile}
                      onChange={setPayProofFile}
                      required={!isSuperadmin && payMethod !== 'cash'}
                      label={`Proof of Payment${(!isSuperadmin && payMethod !== 'cash') ? '' : ' (optional)'}`}
                      compact
                    />}
                  </div>
                )}
              </div>
            )}
          </div>


          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={loading} className="text-xs md:text-sm h-8 md:h-10">Cancel</Button>
            <Button type="submit" disabled={loading || items.length === 0} className="text-xs md:text-sm h-8 md:h-10">
              {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Create Invoice
            </Button>
          </DialogFooter>
        </form>
      )}

      {/* ─── VIEW / EDIT MODE ─── */}
      {!isCreateMode && invoice && (
        <div className="space-y-4">
          {/* Invoice Details Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="bg-muted/50 rounded-lg p-2">
              <span className="text-muted-foreground">Invoice #</span>
              <div className="font-medium">{invoice.invoice_number}</div>
            </div>
            <div className="bg-muted/50 rounded-lg p-2">
              <span className="text-muted-foreground">Date</span>
              {mode === 'edit' && isSuperadmin && !detailsOnly ? (
                <DatePicker
                  selected={editIssueDate ? new Date(editIssueDate + 'T00:00:00') : undefined}
                  onSelect={(d) => {
                    if (!d) return;
                    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    setEditIssueDate(iso);
                  }}
                  className="h-7 text-xs mt-0.5"
                />
              ) : (
                <div className="font-medium">{formatDate(invoice.issue_date)}</div>
              )}
            </div>
            <div className="bg-muted/50 rounded-lg p-2">
              <span className="text-muted-foreground">Total</span>
              <div className="font-medium">{formatCurrency(mode === 'edit' && !detailsOnly ? editTotals.total : invoice.total_amount)}</div>
            </div>
            <div className="bg-muted/50 rounded-lg p-2">
              <span className="text-muted-foreground">Balance</span>
              {(() => { const bal = mode === 'edit' && !detailsOnly ? editTotals.balanceDue : invoice.balance_due; return (
                <div className={`font-medium ${bal > 0 ? 'text-destructive' : 'text-green-600'}`}>{formatCurrency(bal)}</div>
              ); })()}
            </div>
          </div>

          <Separator />

          {/* ─── ITEMS SECTION ─── */}
          <div>
            <h3 className="text-sm font-medium mb-2">Items {mode === 'edit' ? `(${editItems.length})` : `(${invoice.items.length})`}</h3>

            {mode === 'edit' ? (
              /* Edit mode items — same table layout as Create Invoice */
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader><TableRow>
                      <TableHead className="px-2">Category</TableHead><TableHead className="px-2">Product</TableHead><TableHead className="px-2 w-12">Qty</TableHead><TableHead className="px-2 w-16">Price</TableHead><TableHead className="px-2 w-14">Disc</TableHead><TableHead className="px-2 w-14">Size</TableHead><TableHead className="px-2 w-14">Color</TableHead><TableHead className="px-2">Term/Slot</TableHead><TableHead className="px-2 min-w-[140px]">Remark</TableHead><TableHead className="px-2 w-16 text-right">Total</TableHead><TableHead className="px-1 w-9"></TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {editItems.map((item) => {
                        const metadata = item.metadata as any;
                        const isClassItem = item.category_name === 'Classes' || item.is_lesson;
                        const termIds: string[] = metadata?.term_ids || (metadata?.term_id ? [metadata.term_id] : []);
                        const product = viewProducts.find(p => p.id === item.product_id);
                        const leEdit = leByProduct[item.product_id];
                        const availableSizes: string[] = leEdit?.sizes?.length ? leEdit.sizes : ((product as any)?.available_sizes || (product as any)?.available_variants?.sizes || []);
                        const availableColors: string[] = leEdit?.designs?.length ? leEdit.designs : ((product as any)?.available_variants?.colors || []);
                        const isGradingItem = (product?.category_name || item.category_name) === 'Grading';
                        const currentSlotId = metadata?.grading_slot_id || '';
                        const branchSlots = gradingSlots.filter(s =>
                          s.branch_id === invoice.branch_id ||
                          (Array.isArray(s.available_branch_ids) && s.available_branch_ids.includes(invoice.branch_id || ''))
                        );
                        return (
                          <TableRow key={item.id}>
                            <TableCell className="px-2 text-muted-foreground">{product?.category_name || item.category_name || '-'}</TableCell>
                            <TableCell className="px-2 min-w-[180px]">
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button disabled={detailsOnly} variant="outline" role="combobox" className="w-full justify-between font-normal h-7 text-xs">
                                    <span className="truncate">{item.metadata?.discount_kind ? (item.product_name || item.description) : item.product_id ? (viewProducts.find(p => p.id === item.product_id)?.name || item.description || 'Select...') : 'Select product...'}</span>{item.metadata?.manual_early ? <Badge variant="outline" className="ml-1 h-4 px-1 text-[9px]">Manual</Badge> : null}
                                    <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[280px] p-0 max-h-[60vh] overflow-hidden" align="start">
                                  <Command><CommandInput placeholder="Search products..." /><CommandList
                                    className="max-h-[300px] overflow-y-auto overscroll-contain"
                                    onWheel={(e) => e.stopPropagation()}
                                    onTouchMove={(e) => e.stopPropagation()}
                                  ><CommandEmpty>No products available for this branch.</CommandEmpty><CommandGroup>
                                    {viewProducts.filter(p => p.is_active && !hiddenProductIds.has(p.id) && (!branchAvailableProductIds || branchAvailableProductIds.has(p.id))).map(p => (
                                      <CommandItem key={p.id} value={p.name} onSelect={() => handleEditProductChange(item.id, p.id)}>
                                        <Check className={cn("mr-2 h-3 w-3", item.product_id === p.id ? "opacity-100" : "opacity-0")} />
                                        <span className="text-xs">{p.name}</span>
                                      </CommandItem>
                                    ))}
                                  </CommandGroup></CommandList></Command>
                                </PopoverContent>
                              </Popover>
                              {!item.metadata?.discount_kind && <Input disabled={detailsOnly} aria-label="Line description" value={item.description || ''} maxLength={200} onChange={(e) => { const v = e.target.value; setEditItems(prev => prev.map(ei => ei.id !== item.id ? ei : { ...ei, description: v, product_name: v })); }} placeholder="Description" className="h-7 text-xs mt-1" />}
                            </TableCell>
                            <TableCell className="px-2"><Input disabled={detailsOnly} type="number" min={1} value={item.quantity} onChange={(e) => handleEditItemFieldChange(item.id, 'quantity', parseInt(e.target.value) || 1)} className="w-12 h-7 text-xs px-1" /></TableCell>
                            <TableCell className="px-2"><Input disabled={detailsOnly} type="number" step="0.01" min={0} value={item.unit_price} onChange={(e) => handleEditItemFieldChange(item.id, 'unit_price', parseFloat(e.target.value) || 0)} className="w-16 h-7 text-xs px-1" /></TableCell>
                            <TableCell className="px-2">{item.metadata?.discount_kind ? <span className="text-muted-foreground">-</span> : <LineDiscountPopover disabled={detailsOnly} discountType={item.discount_type} discountValue={item.discount_value} onChange={(type, value) => handleEditItemDiscountChange(item.id, type, value)} earlyAvailable={editEarlyAvailable(item)} siblingAvailable={editSiblingAvailable(item)} onAddEarly={(a) => addEditDiscount(item, 'early', a)} onAddSibling={() => addEditDiscount(item, 'sibling')} />}</TableCell>
                            <TableCell className="px-2">{availableSizes.length > 0 ? (
                              <Select value={item.size_variant || ''} onValueChange={(v) => handleEditItemFieldChange(item.id, 'size_variant', v)}>
                                <SelectTrigger className="h-7 w-16 text-xs"><SelectValue placeholder="Size" /></SelectTrigger>
                                <SelectContent>{availableSizes.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                              </Select>
                            ) : <span className="text-muted-foreground">{item.size_variant || '-'}</span>}</TableCell>
                            <TableCell className="px-2">{availableColors.length > 0 ? (
                              <Select value={item.color_variant || ''} onValueChange={(v) => handleEditItemFieldChange(item.id, 'color_variant', v)}>
                                <SelectTrigger className="h-7 w-16 text-xs"><SelectValue placeholder="Color" /></SelectTrigger>
                                <SelectContent>{availableColors.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                              </Select>
                            ) : <span className="text-muted-foreground">{item.color_variant || '-'}</span>}</TableCell>
                            <TableCell className="px-2">
                              {isClassItem && invoice.branch_id ? (
                                branchTerms.length > 0 ? (
                                  <Select value={termIds[0] || ''} onValueChange={(newTermId) => {
                                    const newTerm = branchTerms.find(t => t.id === newTermId);
                                    if (!newTerm) return;
                                    setEditItems(prev => {
                                      const next = prev.map(ei => ei.id !== item.id ? ei : { ...ei, metadata: { ...(ei.metadata as any || {}), term_id: newTermId, term_ids: [newTermId] } });
                                      return syncEditSplitDiscountGroup(next, newTermId);
                                    });
                                    setTermDataMap(prev => ({ ...prev, [newTermId]: newTerm }));
                                    setEditingClassSlots(prev => ({ ...prev, [item.id]: [] }));
                                  }}>
                                    <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Term" /></SelectTrigger>
                                    <SelectContent>{branchTerms.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                                  </Select>
                                ) : <span className="text-muted-foreground text-xs">No terms</span>
                              ) : isGradingItem ? (
                                branchSlots.length > 0 ? (
                                  <Select value={currentSlotId} onValueChange={(newSlotId) => {
                                    setEditItems(prev => prev.map(ei => ei.id !== item.id ? ei : { ...ei, metadata: { ...(ei.metadata as any || {}), grading_slot_id: newSlotId } }));
                                  }}>
                                    <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Slot" /></SelectTrigger>
                                    <SelectContent>
                                      {branchSlots.map(s => (
                                        <SelectItem key={s.id} value={s.id}>
                                          {s.title || `${s.branch_name} - ${formatDate(new Date(s.grading_date))}`}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                ) : <span className="text-muted-foreground text-[10px] leading-tight block">No grading slots for this branch — create one in Sales → Grading</span>
                              ) : <span className="text-muted-foreground">-</span>}
                            </TableCell>
                            <TableCell className="px-2"><Input disabled={detailsOnly} value={(item as any).remark || ''} onChange={(e) => { const v = e.target.value; setEditItems(prev => prev.map(ei => ei.id !== item.id ? ei : ({ ...ei, remark: v } as any))); }} placeholder="Why this change?" className="h-7 text-xs min-w-[140px]" /></TableCell>
                            <TableCell className="px-2 font-medium text-right">{formatCurrency(item.total_amount)}</TableCell>
                            <TableCell className="px-1"><Button disabled={detailsOnly} type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleRemoveEditItem(item.id)}><Trash2 className="h-3.5 w-3.5" /></Button></TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Class schedule selectors — one per class item, below the table like Create Invoice */}
                {editItems.map((item) => {
                  const metadata = item.metadata as any;
                  const isClassItem = item.category_name === 'Classes' || item.is_lesson;
                  if (!isClassItem || !invoice.branch_id) return null;
                  const termIds: string[] = metadata?.term_ids || (metadata?.term_id ? [metadata.term_id] : []);
                  const classSlots = editingClassSlots[item.id] || [];
                  const product = viewProducts.find(p => p.id === item.product_id);
                  return (
                    <div key={`sched-${item.id}`} className="space-y-1 md:space-y-2 mt-2">
                      {metadata?.term_id && invoice.student_id && (
                        <div className="space-y-1">
                          <h4 className="text-xs md:text-sm font-medium">{product?.name || 'Class'} — Weeks covered</h4>
                          {!editCoverage[item.id] && !metadata?.coverage_start && <p className="text-[11px] text-muted-foreground">No weeks recorded yet — tap the first week this payment is for.</p>}
                          <TermWeekStrip
                            studentId={invoice.student_id}
                            termId={metadata.term_id}
                            weeks={Number(metadata?.weeks) || Math.ceil(Number(item.quantity) || 0)}
                            value={editCoverage[item.id] || metadata?.coverage_start || null}
                            onChange={(v) => setEditCoverage(prev => ({ ...prev, [item.id]: v }))}
                            excludeInvoiceId={invoice.id}
                            label="Covers"
                            splitLineId={item.id}
                            splitLines={editItems.filter((line) => {
                              const md = line.metadata as any;
                              return !md?.discount_kind && (line.category_name === 'Classes' || line.is_lesson) && md?.term_id === metadata.term_id;
                            }).map((line) => ({
                              id: line.id,
                              weeks: Number((line.metadata as any)?.weeks) || Math.ceil(Number(line.quantity) || 0),
                              coverageStart: editCoverage[line.id] || (line.metadata as any)?.coverage_start || null,
                              label: line.product_name || line.description,
                            }))}
                          />
                        </div>
                      )}
                      <h4 className="text-xs md:text-sm font-medium">{product?.name || 'Class'} — Select Class Schedule</h4>
                      {termIds.map(termId => {
                        const term = termDataMap[termId];
                        if (!term) return null;
                        return (
                          <ClassScheduleSelector key={termId} branchId={invoice.branch_id!} classesLoader={accessMode ? async () => (await getCatalog()).timetables.filter(t => t.branch_id === invoice.branch_id) : undefined} studentAge={studentAge} selectedSlots={editingClassSlots[item.id] || []} onSlotsChange={(slots) => setEditingClassSlots(prev => ({ ...prev, [item.id]: slots }))} term={term} allowedClassTypes={product?.allowed_class_types} allowedDays={product?.lesson_days} lessonsPerWeek={product?.lessons_per_week} studentAllowedClassTypes={viewStudentAllowedClassTypes} />
                        );
                      })}
                      {classSlots.length > 0 && renderClassSlotBadges(classSlots)}
                    </div>
                  );
                })}

                <Button disabled={detailsOnly} variant="outline" className="w-full mt-2 h-8 text-xs" onClick={handleAddEditItem}><Plus className="h-3.5 w-3.5 mr-1" />Add Item</Button>
                {term4 && discountProductIds.early && !detailsOnly && <Button variant="outline" className="w-full mt-1 h-8 text-xs" onClick={addStandaloneEarlyEdit}><Plus className="h-3.5 w-3.5 mr-1" />Add {term4.name} early discount (manual)</Button>}
                <Separator className="my-3" />
                <div className="flex justify-end">
                  <div className="w-full md:w-64 space-y-1.5">
                    <div className="flex justify-between text-xs md:text-sm"><span>Subtotal:</span><span>{formatCurrency(detailsOnly ? invoice.subtotal : editTotals.subtotal)}</span></div>
                    <div className="flex justify-between text-xs md:text-sm text-muted-foreground"><span>{editTaxRatePct > 0 ? `GST (${editTaxRatePct}%${editIsTaxInclusive ? ' incl.' : ''})` : 'Tax'}:</span><span>{formatCurrency(detailsOnly ? invoice.tax_amount : editTotals.tax)}</span></div>
                    <Separator />
                    <div className="flex justify-between font-bold text-sm md:text-base"><span>Total:</span><span>{formatCurrency(detailsOnly ? invoice.total_amount : editTotals.total)}</span></div>
                    <div className="flex justify-between text-xs md:text-sm"><span>Paid:</span><span className="text-green-600">{formatCurrency(invoice.amount_paid)}</span></div>
                    <div className="flex justify-between font-bold text-sm md:text-base"><span>Balance Due:</span><span className={editTotals.balanceDue > 0 ? 'text-destructive' : 'text-green-600'}>{formatCurrency(detailsOnly ? invoice.balance_due : editTotals.balanceDue)}</span></div>
                  </div>
                </div>
              </>
            ) : (
              /* View mode items with refund */
              <>
                <div className="space-y-2">
                  {invoice.items.map((item) => {
                    const metadata = item.metadata as any;
                    const classSlots: string[] = metadata?.selected_class_slots || [];
                    const lineDiscount = metadata?.line_discount;
                    const isRefunded = metadata?.refunded === true;
                    const canRefund = !isRefunded && !isCancelled && isPaidOrVerified && !metadata?.discount_for_item; // discounts follow their class line

                    return (
                      <div key={item.id} className={cn("border rounded-lg p-2.5 space-y-1.5", isRefunded && "opacity-60")}>
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <div className={cn("text-xs font-medium", isRefunded && "line-through")}>{item.product_name || item.description}</div>
                            {item.size_variant && <div className="text-[10px] text-muted-foreground">Size: {item.size_variant}</div>}
                            {(() => {
                              const itemTermIds: string[] = metadata?.term_ids || (metadata?.term_id ? [metadata.term_id] : []);
                              const termNames = itemTermIds.map((id: string) => termDataMap[id]?.name).filter(Boolean);
                              return termNames.length > 0 ? <div className="text-[10px] text-muted-foreground">Term: {termNames.join(', ')}</div> : null;
                            })()}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {isRefunded && <Badge variant="secondary" className="text-[10px]">Refunded</Badge>}
                            <div className={cn("text-xs font-semibold whitespace-nowrap", isRefunded && "line-through")}>{formatCurrency(item.total_amount)}</div>
                            {canRefund && pendingReq.refund_item_ids?.includes(item.id) && (
                              <Badge variant="outline" className="text-[10px]">Pending approval</Badge>
                            )}
                            {canRefund && !pendingReq.refund_item_ids?.includes(item.id) && (
                              <Button variant="ghost" size="icon" className="h-6 w-6 text-orange-600 hover:text-orange-700" title="Refund as credit" onClick={() => { setRefundCreditItemId(item.id); setRefundCreditOpen(true); }}>
                                <Undo2 className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-3 text-[10px] text-muted-foreground">
                          <span>{item.quantity} × {formatCurrency(item.unit_price)}</span>
                          {lineDiscount?.value && lineDiscount.value > 0 && <span className="text-orange-600">Disc: {lineDiscount.type === 'percentage' ? `${lineDiscount.value}%` : formatCurrency(lineDiscount.value)}</span>}
                          {item.tax_amount > 0 && <span>Tax: {formatCurrency(item.tax_amount)}</span>}
                        </div>
                        {classSlots.length > 0 && renderClassSlotBadges(classSlots)}
                      </div>
                    );
                  })}
                </div>
                <Separator className="my-3" />
                <div className="flex justify-end">
                  <div className="w-full md:w-64 space-y-1.5">
                    <div className="flex justify-between text-xs md:text-sm"><span>{invoice.tax_amount > 0 ? 'Subtotal (before GST):' : 'Subtotal:'}</span><span>{formatCurrency(invoice.subtotal)}</span></div>
                    {invoice.discount_amount > 0 && <div className="flex justify-between text-xs md:text-sm text-green-600"><span>Discount:</span><span>-{formatCurrency(invoice.discount_amount)}</span></div>}
                    <div className="flex justify-between text-xs md:text-sm"><span>{invoice.subtotal - (invoice.discount_amount || 0) > 0 && invoice.tax_amount > 0 ? `GST (${Math.round((invoice.tax_amount / (invoice.subtotal - (invoice.discount_amount || 0))) * 100)}%):` : 'GST:'}</span><span>{formatCurrency(invoice.tax_amount)}</span></div>
                    <Separator />
                    <div className="flex justify-between font-bold text-sm md:text-base"><span>Total:</span><span>{formatCurrency(invoice.total_amount)}</span></div>
                    <div className="flex justify-between text-xs md:text-sm"><span>Paid:</span><span className="text-green-600">{formatCurrency(invoice.amount_paid)}</span></div>
                    <div className="flex justify-between font-bold text-sm md:text-base"><span>Balance Due:</span><span className={invoice.balance_due > 0 ? 'text-destructive' : 'text-green-600'}>{formatCurrency(invoice.balance_due)}</span></div>
                  </div>
                </div>
              </>
            )}
          </div>

          <Separator />

          {/* ─── PAYMENTS SECTION ─── */}
          <div>
            <h3 className="text-sm font-medium mb-2">Payments ({payments.length})</h3>
            {payments.length === 0 ? (
              <div className="text-center py-4">
                <CreditCard className="mx-auto h-6 w-6 text-muted-foreground mb-1" />
                <p className="text-xs text-muted-foreground mb-2">No payments recorded</p>
                {invoice.balance_due > 0 && (
                  <CreatePaymentDialog trigger={<Button disabled={detailsOnly} size="sm" className="h-7 text-xs"><DollarSign className="h-3 w-3 mr-1" />Record Payment</Button>} preSelectedInvoiceId={invoice.id} onPaymentCreated={loadInvoiceData} />
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {payments.map((payment) => (
                  <div key={payment.id} className="border rounded-lg p-2.5 space-y-1">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="text-xs font-medium">{payment.payment_number}</div>
                        <div className="text-[10px] text-muted-foreground">{formatDate(payment.payment_date)}</div>
                      </div>
                      <div className="text-xs font-semibold text-green-600">{formatCurrency(payment.amount)}</div>
                    </div>
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="text-[10px] h-5">{payment.payment_method.replace('_', ' ')}</Badge>
                      <div className="flex items-center gap-0.5">
                        {payment.reference_number && <span className="text-[10px] text-muted-foreground mr-1">Ref: {payment.reference_number}</span>}
                        {payment.proof_of_payment_url && (
                          <Button variant="ghost" size="icon" className="h-6 w-6" asChild><a href={payment.proof_of_payment_url} target="_blank" rel="noopener noreferrer"><Eye className="h-3 w-3" /></a></Button>
                        )}
                        {payment.proof_of_payment_url && (
                          <Button variant="ghost" size="icon" className="h-6 w-6" title="Rescan image for amount" disabled={detailsOnly || rescan[payment.id]?.busy} onClick={() => handleRescanPayment(payment.id)}>{rescan[payment.id]?.busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ScanSearch className="h-3 w-3" />}</Button>
                        )}
                        <Button disabled={detailsOnly} variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => { setPaymentToDelete(payment); setDeleteReason(''); setDeleteDialogOpen(true); }}><Trash2 className="h-3 w-3" /></Button>
                      </div>
                    </div>
                    <PaymentOverpaymentDetails payment={payment} />
                    {sharedTransferNote(payment) && <div className="text-[10px] text-muted-foreground break-words">{sharedTransferNote(payment)}</div>}
                    {rescan[payment.id]?.status && (() => {
                      const rs = rescan[payment.id];
                      if (rs!.status === 'unreadable' || rs!.amount == null) return <div className="text-[10px] text-muted-foreground">Couldn't read amount</div>;
                      const same = Math.round(Number(rs!.amount) * 100) === Math.round(Number(payment.amount) * 100);
                      const shared = rs!.shared || isSharedTransferPayment(payment);
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                          <span className={same ? 'text-green-600' : 'text-muted-foreground'}>{same ? 'Matches · ' : ''}Proof shows {formatCurrency(Number(rs!.amount))} · Recorded {formatCurrency(Number(payment.amount))}</span>
                          {shared
                            ? <span className="w-full text-muted-foreground">{rs!.note && !sharedTransferNote(payment) ? rs!.note : 'The full transfer cannot be applied to one invoice.'}</span>
                            : !same && <Button size="sm" variant="outline" className="h-6 text-[10px]" disabled={detailsOnly || rs!.applying} onClick={() => handleApplyScannedAmount(payment.id)}>Update payment to {formatCurrency(Number(rs!.amount))}</Button>}
                        </div>
                      );
                    })()}
                  </div>
                ))}
                {invoice.balance_due > 0 && (
                  <div className="flex justify-end mt-2">
                    <CreatePaymentDialog trigger={<Button disabled={detailsOnly} size="sm" className="h-7 text-xs"><DollarSign className="h-3 w-3 mr-1" />Record Another Payment</Button>} preSelectedInvoiceId={invoice.id} onPaymentCreated={loadInvoiceData} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Edit mode footer */}
          {mode === 'edit' && (
            <DialogFooter className="mt-3">
              <Button variant="outline" onClick={() => detailsOnly ? setDialogOpen(false) : setMode('view')} className="h-8 text-xs md:text-sm md:h-10">Cancel</Button>
              <Button onClick={handleSaveWithApproval} disabled={saving} className="h-8 text-xs md:text-sm md:h-10">
                {saving && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}
                <Save className="h-3.5 w-3.5 mr-1" />
                {!detailsOnly && isPaidOrVerified && !isSuperadmin ? 'Submit for Approval' : 'Save Changes'}
              </Button>
            </DialogFooter>
          )}
        </div>
      )}
    </DialogContent>
  );

  return (
    <>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        {isCreateMode && trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
        {dialogContent}
      </Dialog>

      {/* Delete draft confirmation */}
      <AlertDialog open={deleteDraftOpen} onOpenChange={setDeleteDraftOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete draft {invoice?.invoice_number}?</AlertDialogTitle>
            <AlertDialogDescription>No payments have been made. The invoice and its linked grading, lessons and bookings will be removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingDraft}>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); handleDeleteDraft(); }} disabled={deletingDraft} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deletingDraft && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}Delete draft
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Negative balance must be resolved as student credit before saving. */}
      <AlertDialog open={overpaymentCreditPromptOpen} onOpenChange={setOverpaymentCreditPromptOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send overpayment for superadmin approval?</AlertDialogTitle>
            <AlertDialogDescription>
              This invoice is overpaid by {formatCurrency(editOverpayment)}. Set the invoice balance to {formatCurrency(0)} and send this amount to a superadmin, who decides whether it becomes credit for this student, a sibling, or pays another invoice?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              onClick={(event) => {
                event.preventDefault();
                void saveOrSubmitAdjustment(true).then(() => setOverpaymentCreditPromptOpen(false));
              }}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}
              Send for Approval & Save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Refund as credit (multi-line) dialog */}
      <RefundAsCreditDialog
        invoiceId={invoice?.id || null}
        open={refundCreditOpen}
        onOpenChange={(o) => { setRefundCreditOpen(o); if (!o) setRefundCreditItemId(null); }}
        initialItemId={refundCreditItemId}
        onRefunded={() => onInvoiceUpdated?.()}
      />

      {/* Refund confirmation dialog */}
      <Dialog open={!!refundItemId} onOpenChange={(open) => { if (!open) setRefundItemId(null); }}>
        <DialogContent className="max-w-[95vw] md:max-w-md p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base md:text-lg">Refund Item</DialogTitle>
            <DialogDescription className="text-xs md:text-sm">
              {isSuperadmin ? 'This will refund the item amount as student credit.' : 'This refund request will be sent for superadmin approval.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs md:text-sm">Reason for refund</Label>
            <Textarea value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Enter reason..." rows={2} className="text-xs" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundItemId(null)} className="h-8 text-xs md:h-10">Cancel</Button>
            <Button variant="destructive" onClick={handleRefundItem} disabled={isRefunding || !refundReason.trim()} className="h-8 text-xs md:h-10">
              {isRefunding && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}
              {isSuperadmin ? 'Refund Now' : 'Submit Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel & Refund Dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent className="max-w-[95vw] md:max-w-md p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base md:text-lg">{isSuperadmin ? 'Cancel Invoice & Refund' : 'Request Invoice Cancellation'}</DialogTitle>
            <DialogDescription className="text-xs md:text-sm">
              {isSuperadmin ? 'This will cancel the invoice and refund all payments as student credits.' : 'Choose the refund outcome. Your request and choice will be sent to a superadmin for approval.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="p-3 bg-muted rounded-lg space-y-1.5">
              <div className="flex justify-between text-xs md:text-sm"><span className="text-muted-foreground">Invoice:</span><span className="font-medium">{invoice?.invoice_number}</span></div>
              <div className="flex justify-between text-xs md:text-sm"><span className="text-muted-foreground">Total:</span><span className="font-medium">{invoice ? formatCurrency(invoice.total_amount) : ''}</span></div>
              <div className="flex justify-between text-xs md:text-sm"><span className="text-muted-foreground">Paid:</span><span className="font-medium">{invoice ? formatCurrency(invoice.amount_paid) : ''}</span></div>
            </div>
            {!isSuperadmin && Number(invoice?.amount_paid || 0) > 0 && (
              <InvoiceRefundChoiceField
                idPrefix="invoice-editor-cancel-refund"
                paid={Number(invoice?.amount_paid || 0)}
                value={cancelRefundChoice}
                onChange={setCancelRefundChoice}
                disabled={isCancelling}
              />
            )}
            <div className="space-y-1.5">
              <Label className="text-xs md:text-sm">Reason for cancellation</Label>
              <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Enter reason..." rows={2} className="text-xs" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialogOpen(false)} className="h-8 text-xs md:h-10">Cancel</Button>
            <Button variant="destructive" onClick={handleCancelInvoice} disabled={isCancelling || (!isSuperadmin && Number(invoice?.amount_paid || 0) > 0 && (!cancelReason.trim() || !cancelRefundChoice))} className="h-8 text-xs md:h-10">
              {isCancelling && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}
              {isSuperadmin ? 'Cancel & Refund' : 'Submit Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payment Deletion Request Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-[95vw] md:max-w-md p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base md:text-lg">Request Payment Deletion</DialogTitle>
            <DialogDescription className="text-xs md:text-sm">This deletion request will be sent to a superadmin for approval.</DialogDescription>
          </DialogHeader>
          {paymentToDelete && (
            <div className="space-y-3">
              <div className="p-3 bg-muted rounded-lg space-y-1.5">
                <div className="flex justify-between text-xs md:text-sm"><span className="text-muted-foreground">Payment #:</span><span className="font-medium">{paymentToDelete.payment_number}</span></div>
                <div className="flex justify-between text-xs md:text-sm"><span className="text-muted-foreground">Amount:</span><span className="font-medium text-green-600">{formatCurrency(paymentToDelete.amount)}</span></div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs md:text-sm">Reason for deletion (optional)</Label>
                <Textarea value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Please provide a reason..." rows={2} className="text-xs" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)} className="h-8 text-xs md:h-10">Cancel</Button>
            <Button variant="destructive" onClick={handleSubmitDeleteRequest} disabled={isSubmittingDelete} className="h-8 text-xs md:h-10">
              {isSubmittingDelete && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!discountWarn} onOpenChange={(o) => { if (!o) { if (!discountWarnConfirmed.current) discountWarn?.cancel?.(); discountWarnConfirmed.current = false; setDiscountWarn(null); } }}>
        <AlertDialogContent className="max-w-[95vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{discountWarn?.cancel ? 'Check this price' : 'Check this discount'}</AlertDialogTitle>
            <AlertDialogDescription>{discountWarn?.reason} Overriding will notify the superadmin.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const w = discountWarn; if (!w) return; discountWarnConfirmed.current = true; w.apply(); logDiscountOverride(w.logReason || w.reason, w.amount, w.productName, w.termId); setDiscountWarn(null); }}>Override and apply</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default InvoiceDialog;
