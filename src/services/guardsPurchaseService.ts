/**
 * Service for the public /guards purchase form and /guardspurchase-list admin view.
 * No-auth public submission; superadmin-only reads via RLS.
 */
import { taxRound } from '@/utils/invoiceTotals';
import { taxInclusiveFor } from '@/utils/taxMode';
import { accessPassword } from '@/utils/accessBranchScope';
import { supabase } from '@/integrations/supabase/client';
import { toISODate } from '@/utils/dateFormat';

export type GuardsProductKey = 'gaonhae_set' | 'adidas_set';

export interface GuardsCatalogItem {
  key: GuardsProductKey;
  label: string;
  description: string;
  /** Price INCLUSIVE of 9% SG GST. */
  priceInc: number;
  /** Price EXCLUSIVE of GST (pre-GST). */
  priceEx: number;
}

export const GUARDS_CATALOG: GuardsCatalogItem[] = [
  {
    key: 'gaonhae_set',
    label: 'Gaonhae Protection Guard Set',
    description: 'Arm Guards + Shin Guards + Groin Guard + Canvas Carry Bag',
    priceInc: 174.40,
    priceEx: 160.00,
  },
  {
    key: 'adidas_set',
    label: 'Preorder - Adidas Chest Guard + Head Gear Set',
    description: 'Adidas Chestguard + Adidas Headgear',
    priceInc: 284.30,
    priceEx: 260.83, // 284.30 / 1.09
  },
];

export const GST_RATE = 0.09;

/** Component product IDs used to build invoice line items when matching to a student. */
export const GAONHAE_COMPONENT_IDS = {
  arm: 'bf2a6538-ac60-43d7-9184-58b926730dc5',       // Gaonhae Arm Guard
  shin: '99a35472-5ca9-4003-abe1-fae49e4252ec',      // Gaonhae Shin Guard
  groin_male: 'c77e6aa0-93bd-415e-b1c8-b3053041508c',// Gaonhae Male Groin Guard
  groin_female: '55128dd3-df62-4370-8a3f-ced0a7cc9e9a', // Gaonhae Female Groin Guard
};

export const ADIDAS_COMPONENT_IDS = {
  chestguard: '3c293381-8020-4124-bef5-9808eaf157f3', // Adidas Chestguard
  headgear: 'a403769f-946a-48f2-b0ab-6dc945c4b853',   // Adidas Headgear
};

export interface GuardsCartItem {
  key: string;
  label: string;
  qty: number;
  unit_price_inc: number;
  /** Set for individual catalogue products (null for the bundled packages). */
  product_id?: string | null | undefined;
  /** Variant requirements carried through so staff can pick sizes/colours later. */
  requires_size?: boolean | undefined;
  sizes?: string[] | undefined;
  requires_color?: boolean | undefined;
  /** Limited edition lines carry the chosen size/design directly. */
  size?: string | null | undefined;
  design?: string | null | undefined;
}

/** An item offered on /guards for a given branch. */
export interface GuardsBranchItem {
  item_key: string;
  product_id: string | null;
  item_type: 'package' | 'product';
  name: string;
  description: string | null;
  price: number;
  requires_size: boolean;
  available_sizes: string[] | null;
  requires_color: boolean;
  /** 'Packages' for bundles, otherwise the product's category name. */
  category_name: string;
}


/** Admin view of every candidate item for a branch, with its current setting. */
export interface GuardsBranchAdminItem {
  item_key: string;
  product_id: string | null;
  item_type: 'package' | 'product';
  name: string;
  description: string | null;
  default_price: number;
  is_available: boolean;
  price_override: number | null;
  min_age?: number | null | undefined;
  max_age?: number | null | undefined;
  allowed_belt_levels?: string[] | null | undefined;
}

/** Items available for purchase on the public page for a branch. */
export const getPublicGuardsProducts = async (branchId: string): Promise<GuardsBranchItem[]> => {
  const { data, error } = await supabase.rpc('get_public_guards_products', { p_branch_id: branchId });
  if (error) throw error;
  return ((data || []) as any[]).map((r) => ({
    ...r,
    price: Number(r.price),
    available_sizes: r.available_sizes || null,
    category_name: r.category_name || 'Packages',

  })) as GuardsBranchItem[];
};

export const getGuardsProductsForBranchAdmin = async (branchId: string): Promise<GuardsBranchAdminItem[]> => {
  const { data, error } = await supabase.rpc('get_guards_products_for_branch_admin' as any, { p_branch_id: branchId, p_password: accessPassword() });
  if (error) throw error;
  return ((data || []) as any[]).map((r) => ({
    ...r,
    default_price: Number(r.default_price ?? 0),
    price_override: r.price_override === null || r.price_override === undefined ? null : Number(r.price_override),
  })) as GuardsBranchAdminItem[];
};

export const setGuardsProductBranchSetting = async (
  branchId: string,
  itemKey: string,
  productId: string | null,
  available: boolean,
  priceOverride: number | null,
  actor?: string | null,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_set_guards_product_branch_setting' as any, {
    p_branch_id: branchId,
    p_item_key: itemKey,
    p_product_id: productId,
    p_available: available,
    p_price_override: priceOverride,
    p_actor: actor || null,
    p_password: accessPassword(),
  });
  if (error) throw error;
};

export interface CopyGuardsBranchSettingsResult {
  branches_updated: number;
  items_copied: number;
}

/** Copies saved availability, price overrides, or both from one branch to other authorised branches. */
export const copyGuardsProductBranchSettings = async (
  sourceBranchId: string,
  targetBranchIds: string[],
  copyAvailability: boolean,
  copyPrices: boolean,
  actor?: string | null,
): Promise<CopyGuardsBranchSettingsResult> => {
  const { data, error } = await supabase.rpc('admin_copy_guards_product_branch_settings' as any, {
    p_source_branch_id: sourceBranchId,
    p_target_branch_ids: targetBranchIds,
    p_copy_availability: copyAvailability,
    p_copy_prices: copyPrices,
    p_actor: actor || null,
    p_password: accessPassword(),
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    branches_updated: Number(row?.branches_updated ?? 0),
    items_copied: Number(row?.items_copied ?? 0),
  };
};

/** Product-wide age + belt limits (apply at every branch). Empty belts = all belts. */
export const setGuardsProductRestrictions = async (
  productId: string,
  minAge: number | null,
  maxAge: number | null,
  belts: string[] | null,
  actor?: string | null,
): Promise<void> => {
  const { error } = await supabase.rpc('admin_set_guards_product_restrictions' as any, {
    p_product_id: productId,
    p_min_age: minAge,
    p_max_age: maxAge,
    p_belts: belts && belts.length ? belts : null,
    p_actor: actor || null,
    p_password: accessPassword(),
  });
  if (error) throw error;
};


export interface SubmitGuardsPurchaseInput {
  first_name: string;
  last_name: string;
  date_of_birth: string; // ISO yyyy-MM-dd
  branch_id: string;
  gender: string;
  current_belt: string | null;
  email: string;
  phone: string;
  items: GuardsCartItem[];
  payment_method: 'paynow' | 'bank_transfer';
  proof_file: File;
  is_singapore: boolean;
  /** Stable id per form attempt — retries with the same ref return the original row. */
  client_ref?: string | undefined;
}

export interface VariantSelection {
  size?: string | undefined;
  color?: string | undefined;
  gender?: 'male' | 'female' | undefined;
}

export type VariantSelectionsMap = Record<string, VariantSelection>;

/** Sentinel key used for the Gaonhae Groin Guard component which requires gender selection. */
export const GAONHAE_GROIN_KEY = 'gaonhae_groin';

export interface GuardsPurchaseRow {
  id: string;
  reference_number: string | null;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  branch_id: string | null;
  branch_name?: string | null | undefined;
  gender: string | null;
  current_belt: string | null;
  email: string | null;
  phone: string | null;
  items: any;
  subtotal: number;
  gst_amount: number;
  total: number;
  payment_method: string | null;
  proof_url: string | null;
  sale_status: string;
  collected: boolean;
  collected_at: string | null;
  collected_by: string | null;
  matched_student_id: string | null;
  invoice_id: string | null;
  notes: string | null;
  variant_selections: VariantSelectionsMap | null;
  created_at: string;
  updated_at: string;
  invoice_status?: string | null | undefined;
  invoice_number?: string | null | undefined;
  collected_signature_url?: string | null | undefined;
  collected_items?: Record<string, { at: string; by: string | null }> | undefined;
  has_signature?: boolean | undefined;
  /** The linked invoice has a payment waiting to be checked. */
  invoice_payment_pending?: boolean | null | undefined;
  /** Linked invoice figures: total, payments recorded (rejected excluded) and balance still owed. */
  invoice_total?: number | null | undefined;
  invoice_paid?: number | null | undefined;
  invoice_balance?: number | null | undefined;
}

export interface PurchaseComponentSpec {
  product_id: string;
  name: string;
  sizes: string[];
  colors: string[]; // empty array => no color choice required
  genderChoice?: boolean | undefined; // when true, staff must pick male/female
}

/** Numeric size ranges for uniform products (used for legacy rows without stored sizes). */
const UNIFORM_SIZE_FALLBACKS: { match: RegExp; sizes: string[] }[] = [
  { match: /white uniform/i, sizes: ['100','110','120','130','140','150','160','170','180','190'] },
  { match: /poom uniform/i, sizes: ['120','130','140','150','160','170'] },
  { match: /(poomsae|dan uniform|dan champ)/i, sizes: ['150','160','170','180','190'] },
];

const sizesForItem = (name: string, stored?: unknown): string[] => {
  if (Array.isArray(stored) && stored.length) return stored as string[];
  const hit = UNIFORM_SIZE_FALLBACKS.find(f => f.match.test(name || ''));
  return hit ? hit.sizes : ['XS','S','M','L','XL'];
};

/** Lines of an order created from a staff invoice (item key `inv:<invoice_item_id>`). */
export interface InvoiceVariantLine { itemId: string; name: string; qty: number; size: string | null; design: string | null; sizes: string[] }
export const invoiceVariantLines = (items: any[]): InvoiceVariantLine[] =>
  (items || []).filter((it: any) => String(it?.key || '').startsWith('inv:')).map((it: any) => ({
    itemId: String(it.key).slice(4),
    name: it.label || 'Item',
    qty: Number(it.qty || 1),
    size: it.size ? String(it.size) : null,
    design: it.design ? String(it.design) : null,
    sizes: [...sizesForItem(it.label || ''), 'One size'],
  }));

/** Save size/colour on the invoice line behind a staff-invoice order (amounts unchanged). */
export const setGuardsInvoiceVariant = async (id: string, itemId: string, size: string, color: string | null): Promise<void> => {
  const { error } = await supabase.rpc('public_set_guards_invoice_variant' as any, {
    p_id: id, p_item_id: itemId, p_size: size, p_color: color,
  });
  if (error) throw error;
};

/** Build the list of components that need a size/color choice for a purchase. */
export const getComponentsForCart = (
  items: GuardsCartItem[] | any[],
  _gender: string | null,
): PurchaseComponentSpec[] => {
  const out: PurchaseComponentSpec[] = [];
  for (const it of items || []) {
    if (it.key === 'gaonhae_set') {
      out.push({ product_id: GAONHAE_COMPONENT_IDS.arm, name: 'Gaonhae Arm Guard', sizes: ['XS','S','M','L','XL'], colors: [] });
      out.push({ product_id: GAONHAE_COMPONENT_IDS.shin, name: 'Gaonhae Shin Guard', sizes: ['XS','S','M','L','XL'], colors: [] });
      out.push({
        product_id: GAONHAE_GROIN_KEY,
        name: 'Gaonhae Groin Guard',
        sizes: ['XS','S','M','L','XL'],
        colors: [],
        genderChoice: true,
      });
    } else if (it.key === 'adidas_set') {
      out.push({ product_id: ADIDAS_COMPONENT_IDS.chestguard, name: 'Adidas Chestguard', sizes: ['Size 1','Size 2','Size 3','Size 4','Size 5'], colors: [] });
      out.push({ product_id: ADIDAS_COMPONENT_IDS.headgear, name: 'Adidas Headgear', sizes: ['XS','S','M','L','XL'], colors: ['Red','Blue'] });
    } else if (it.requires_size || it.requires_color) {
      out.push({
        product_id: it.product_id || it.key,
        name: it.label || 'Item',
        sizes: sizesForItem(it.label || '', it.sizes),
        colors: it.requires_color ? ['Red','Blue','Black','White'] : [],
      });
    }

  }
  return out;
};


export const isVariantSelectionComplete = (
  items: GuardsCartItem[] | any[],
  gender: string | null,
  selections: VariantSelectionsMap | null,
): boolean => {
  const invLines = invoiceVariantLines(items);
  if (invLines.length) return invLines.every((l) => !!l.size);
  const specs = getComponentsForCart(items, gender);
  // Limited edition lines carry their size/design from the order itself.
  if (!specs.length) return (items || []).some((it: any) => String(it?.key || '').startsWith('le:'));
  const sel = selections || {};
  return specs.every((s) => {
    const v = sel[s.product_id];
    if (!v?.size) return false;
    if (s.colors.length > 0 && !v.color) return false;
    if (s.genderChoice && !v.gender) return false;
    return true;
  });
};

const withTimeout = <T,>(p: Promise<T>, ms: number, label: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(
      () => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s — please check your connection and try again`)),
      ms,
    );
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });

const toUserFacingError = (stage: string, err: unknown): Error => {
  const message = err instanceof Error ? err.message : String((err as any)?.message || 'unknown error');
  if (/row-level security|permission denied|42501/i.test(message)) {
    return new Error(`${stage} is blocked by access rules. Please refresh and try again.`);
  }
  return new Error(`${stage} failed: ${message}`);
};

export const submitGuardsPurchase = async (
  input: SubmitGuardsPurchaseInput,
): Promise<{ id: string; reference_number: string | null }> => {
  if (!input.items.length) throw new Error('No items selected');
  if (!input.proof_file) throw new Error('Proof of payment required');
  if (!input.proof_file.type.startsWith('image/')) throw new Error('Proof of payment must be an image file');

  const fn = input.first_name.trim().toUpperCase();
  const ln = input.last_name.trim().toUpperCase();

  // Upload proof first
  const ext = input.proof_file.name.split('.').pop() || 'jpg';
  const ts = Date.now();
  const safeName = `${fn}_${ln}`.replace(/[^a-z0-9_]/gi, '_');
  const path = `public-guards/${input.branch_id}/${ts}_${safeName}.${ext}`;
  console.info('[/guards] uploading proof', { path, size: input.proof_file.size, type: input.proof_file.type });
  const { error: uploadError } = await withTimeout(
    supabase.storage
      .from('payment-proofs')
      .upload(path, input.proof_file, {
        upsert: false,
        contentType: input.proof_file.type,
      }),
    30000,
    'Proof upload',
  );
  if (uploadError) {
    console.error('[/guards] proof upload error', uploadError);
    throw toUserFacingError('Proof upload', uploadError);
  }

  const { data: signed } = await supabase.storage
    .from('payment-proofs')
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
  const proofUrl = signed?.signedUrl ?? path;

  // Totals — Singapore adds GST on top until 2027 Term 1, then prices include GST (subtotal = total).
  const subtotal = input.items.reduce((s, it) => s + it.unit_price_inc * it.qty, 0);
  const sgInclusive = input.is_singapore && taxInclusiveFor('Singapore', null);
  const gstAmount = !input.is_singapore ? 0 : sgInclusive ? taxRound(subtotal - subtotal / (1 + GST_RATE)) : taxRound(subtotal * GST_RATE);
  const totalInc = Number((sgInclusive ? subtotal : subtotal + gstAmount).toFixed(2));

  const row = {
    first_name: fn,
    last_name: ln,
    date_of_birth: input.date_of_birth,
    branch_id: input.branch_id,
    gender: (input.gender || '').toLowerCase() || null,
    current_belt: input.current_belt || null,
    email: input.email.trim().toLowerCase() || null,
    phone: input.phone.trim() || null,
    items: input.items as any,
    subtotal: Number(subtotal.toFixed(2)),
    gst_amount: Number(gstAmount.toFixed(2)),
    total: Number(totalInc.toFixed(2)),
    payment_method: input.payment_method,
    proof_url: proofUrl,
    sale_status: 'pending_verification' as const,
    client_ref: input.client_ref ?? null,
  };

  console.info('[/guards] calling submit_guards_purchase RPC');
  const { data, error } = await withTimeout(
    Promise.resolve(supabase.rpc('submit_guards_purchase' as any, { _row: row as any })),
    15000,
    'Submission',
  );
  if (error) {
    console.error('[/guards] RPC error', error);
    throw toUserFacingError('Submission', error);
  }
  const inserted = Array.isArray(data) ? data[0] : data;
  if (!inserted) throw new Error('Submission failed: no record returned');
  console.info('[/guards] submitted', inserted);

  // Server reads the proof; an exact, matched amount auto-verifies via DB trigger.
  void supabase.functions.invoke('scan-payment-proof', {
    body: { guards_purchase_ids: [(inserted as any).id] },
  }).catch(() => null);

  // Fire-and-forget confirmation email
  if (input.email?.trim()) {
    void supabase.functions.invoke('send-transactional-email', {
      body: {
        templateName: 'guards-order-received',
        recipientEmail: input.email.trim().toLowerCase(),
        idempotencyKey: `guards-received-${(inserted as any).id}`,
        templateData: {
          firstName: fn,
          fullName: `${fn} ${ln}`.trim(),
          referenceNumber: (inserted as any).reference_number || '',
          items: input.items.map((it) => ({
            label: it.label,
            qty: it.qty,
            unit_price_inc: it.unit_price_inc,
          })),
          subtotal: Number(subtotal.toFixed(2)),
          gst_amount: Number(gstAmount.toFixed(2)),
          total: Number(totalInc.toFixed(2)),
        },
      },
    }).catch(() => { /* non-blocking */ });
  }


  return inserted as { id: string; reference_number: string | null };
};

// ---------- Admin functions ----------

export const listGuardsPurchases = async (): Promise<GuardsPurchaseRow[]> => {
  const { data, error } = await supabase.rpc('get_public_guards_purchase_list' as any);
  if (error) throw error;
  return (data || []) as GuardsPurchaseRow[];
};

export const updateGuardsPurchase = async (
  id: string,
  patch: Partial<GuardsPurchaseRow>,
): Promise<void> => {
  const { error } = await supabase
    .from('guards_purchases')
    .update(patch as any)
    .eq('id', id);
  if (error) throw error;
};

/** Update the sale status (verify/reject) through the public RPC. */
export const setGuardsStatus = async (id: string, status: string): Promise<void> => {
  const { error } = await supabase.rpc('public_set_guards_status' as any, { p_id: id, p_status: status });
  if (error) throw error;

  // A verified purchase that is already matched must be invoiced right away,
  // whichever screen performed the verification.
  if (status === 'verified' || status === 'paid') {
    const { data } = await supabase
      .from('guards_purchases')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    const row = data as unknown as GuardsPurchaseRow | null;
    if (row?.matched_student_id && !row.invoice_id) {
      await createInvoiceForPurchase(row, row.matched_student_id);
    }
  }
};

/**
 * Persist staff variant (size/colour/gender) choices.
 * Goes through a SECURITY DEFINER RPC so the password-gated /access list
 * (which runs as anon) can save, not just signed-in branch staff.
 */
export const setGuardsVariantSelections = async (
  id: string,
  selections: VariantSelectionsMap,
): Promise<void> => {
  const { error } = await supabase.rpc('public_set_guards_variant_selections' as any, {
    p_id: id,
    p_selections: selections as any,
  });
  if (error) throw error;
};

export const setGuardsCollected = async (
  id: string, collected: boolean, by: string | null,
  opts?: { collectedAt?: string | null | undefined; signatureUrl?: string | null | undefined; itemKeys?: string[] | undefined },
) : Promise<Partial<GuardsPurchaseRow>> => {
  const { data, error } = await supabase.rpc('public_collect_guards_items' as any, {
    p_id: id,
    p_collected: collected,
    p_by: by,
    p_collected_at: opts?.collectedAt ?? null,
    p_signature_url: opts?.signatureUrl ?? null,
    p_item_keys: opts?.itemKeys ?? null,
    p_password: accessPassword(),
  });
  if (error) throw error;

  if (collected && data?.completed_now) {
    const row = (data || {}) as any;
    const email = row.email as string | null;
    if (email) {
      void supabase.functions.invoke('send-transactional-email', {
        body: {
          templateName: 'guards-collected',
          recipientEmail: email,
          idempotencyKey: `guards-collected-${id}`,
          templateData: {
            firstName: row.first_name || '',
            referenceNumber: row.reference_number || '',
          },
        },
      }).catch(() => { /* non-blocking */ });
    }
  }
  return data as Partial<GuardsPurchaseRow>;
};

export interface StudentMatchCandidate {
  id: string;
  student_number: string | null;
  first_name: string;
  last_name: string | null;
  date_of_birth: string | null;
  branch_id: string | null;
  current_belt: string | null;
  email: string | null;
  phone: string | null;
  score: number;
}

const norm = (s?: string | null) => (s || '').trim().toUpperCase();

/** True when more than one student is reachable on this email (a family address). */
const isSharedStudentEmail = async (email?: string | null): Promise<boolean> => {
  const e = (email || '').trim().toLowerCase();
  if (!e) return false;
  const { count, error } = await supabase
    .from('students')
    .select('id', { head: true, count: 'exact' })
    .or(`email.ilike.${e},alt_emails.cs.{${e}}`);
  if (error) return true;
  return (count || 0) > 1;
};

const digits = (s?: string | null) => (s || '').replace(/\D/g, '');

/** True when more than one student is reachable on this mobile (a family number). */
const isSharedStudentPhone = async (phone?: string | null): Promise<boolean> => {
  const d = digits(phone);
  if (d.length < 7) return false;
  const { data, error } = await supabase.from('students').select('phone, alt_phones').limit(5000);
  if (error) return true;
  const hits = (data || []).filter((s: any) =>
    [s.phone, ...((s.alt_phones as string[] | null) || [])].some((v) => {
      const sd = digits(v);
      return sd.length >= 7 && (sd.endsWith(d) || d.endsWith(sd));
    }),
  );
  return hits.length > 1;
};

export const findStudentMatches = async (purchase: GuardsPurchaseRow): Promise<StudentMatchCandidate[]> => {
  const fn = norm(purchase.first_name);
  const ln = norm(purchase.last_name);
  // Fetch students by name match (broad), then score in JS.
  const { data, error } = await supabase
    .from('students')
    .select('id, student_number, first_name, last_name, date_of_birth, branch_id, current_belt, email, alt_emails, phone, alt_phones')
    .or(`first_name.ilike.%${fn}%,last_name.ilike.%${ln}%`)
    .limit(50);
  if (error) throw error;
  const dob = purchase.date_of_birth;
  const branchId = purchase.branch_id;
  // A family email shared by several students says nothing about which child this is.
  const emailShared = await isSharedStudentEmail(purchase.email);
  // Same for a family mobile number: it cannot tell the siblings apart.
  const phoneShared = await isSharedStudentPhone(purchase.phone);
  const purchaseDigits = digits(purchase.phone);
  const scored = (data || []).map((s: any) => {
    let score = 0;
    const sfn = norm(s.first_name);
    const sln = norm(s.last_name);
    // Whole words only: "FARHAN" must never match inside "LANA FARHAN".
    const words = (v: string) => v.split(/[^A-Z]+/).filter(Boolean);
    const fnW = words(fn), lnW = words(ln), sfnW = words(sfn), slnW = words(sln);
    if (sfn === fn) score += 3;
    else if (fnW.length && sfnW.length && fnW.every((w) => sfnW.includes(w))) score += 1;
    if (sln === ln) score += 3;
    else if (lnW.length && slnW.length && slnW.every((w) => lnW.includes(w))) score += 1;
    // A surname that doesn't agree caps the score so it can only ever be a suggestion.
    const surnameOk = slnW.length > 0 && slnW.every((w) => [...lnW, ...fnW].includes(w));
    if (dob && s.date_of_birth === dob) score += 4;
    if (branchId && s.branch_id === branchId) score += 1;
    const knownEmails = [s.email, ...((s.alt_emails as string[] | null) || [])]
      .filter(Boolean)
      .map((e: string) => norm(e));
    if (purchase.email && !emailShared && knownEmails.includes(norm(purchase.email))) score += 1;
    const knownPhones = [s.phone, ...((s.alt_phones as string[] | null) || [])]
      .map((v: string | null) => digits(v))
      .filter((d: string) => d.length >= 7);
    const phoneHit =
      purchaseDigits.length >= 7 &&
      knownPhones.some((d: string) => d.endsWith(purchaseDigits) || purchaseDigits.endsWith(d));
    if (phoneHit && !phoneShared) score += 1;
    if (!surnameOk) score = Math.min(score, 5);
    return { ...s, score };
  });
  return scored
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
};

export const createStudentFromPurchase = async (purchase: GuardsPurchaseRow): Promise<string> => {
  // Generate student_number similar to existing pattern
  const stamp = Date.now().toString().slice(-7);
  const studentNumber = `ST${stamp}`;
  const { data, error } = await supabase
    .from('students')
    .insert({
      student_number: studentNumber,
      first_name: norm(purchase.first_name),
      last_name: norm(purchase.last_name),
      email: purchase.email?.toLowerCase() || null,
      phone: purchase.phone || null,
      date_of_birth: purchase.date_of_birth,
      gender: (purchase.gender || '').toLowerCase() || null,
      current_belt: purchase.current_belt || null,
      branch_id: purchase.branch_id,
      status: 'trial',
      registered_date: toISODate(new Date()),
    } as any)
    .select('id')
    .single();
  if (error) throw error;
  return (data as any).id as string;
};

// ---------- Invoice creation ----------

interface BuildLineItemsResult {
  items: Array<{
    product_id: string;
    description: string;
    quantity: number;
    unit_price: number;
    size_variant?: string | undefined;
    metadata?: Record<string, any> | undefined;
  }>;
  /** Adjustment to apply so post-GST total matches collected price. */
  adjustment: number;
  /** Target post-GST total for this product line group. */
  targetInc: number;
}

const variantLabel = (sel?: VariantSelection): string | undefined => {
  if (!sel) return undefined;
  if (sel.color && sel.size) return `${sel.color} / ${sel.size}`;
  return sel.size || sel.color || undefined;
};

const buildLinesForKey = async (
  key: string,
  qty: number,
  gender: string | null,
  selections: VariantSelectionsMap | null,
  cartItem?: GuardsCartItem,
): Promise<BuildLineItemsResult> => {
  if (key.startsWith('le:') && cartItem?.product_id) {
    // Limited edition: listed price is before GST, the invoice adds GST.
    const { data: prod } = await supabase.from('products').select('id, name').eq('id', cartItem.product_id).maybeSingle();
    const unit = Number(cartItem.unit_price_inc || 0);
    const variant = [cartItem.design, cartItem.size].filter(Boolean).join(' / ');
    const items = prod ? [{
      product_id: prod.id,
      description: cartItem.label || prod.name,
      quantity: qty,
      unit_price: unit,
      size_variant: variant || undefined,
      metadata: { size: cartItem.size || undefined, design: cartItem.design || undefined, limited_edition: true },
    }] : [];
    return { items, adjustment: 0, targetInc: unit * qty };
  }
  if (key !== 'gaonhae_set' && key !== 'adidas_set') {
    // Individual catalogue product ordered directly.
    const productId = cartItem?.product_id || key;
    const { data: prod } = await supabase
      .from('products')
      .select('id, name, base_price')
      .eq('id', productId)
      .maybeSingle();
    const unitInc = Number(cartItem?.unit_price_inc || 0);
    const targetInc = unitInc * qty;
    const targetEx = Number((targetInc / (1 + GST_RATE)).toFixed(2));
    const unitEx = Number((targetEx / qty).toFixed(2));
    const sel = selections?.[productId];
    const items = prod
      ? [{
          product_id: prod.id,
          description: prod.name,
          quantity: qty,
          unit_price: unitEx,
          size_variant: variantLabel(sel),
          metadata: sel ? { size: sel.size, color: sel.color, gender: sel.gender } : undefined,
        }]
      : [];
    return { items, adjustment: 0, targetInc };
  }
  if (key === 'gaonhae_set') {

    const groinSel = selections?.[GAONHAE_GROIN_KEY];
    const chosenGender = groinSel?.gender || ((gender || '').toLowerCase() === 'female' ? 'female' : 'male');
    const groinId = chosenGender === 'female'
      ? GAONHAE_COMPONENT_IDS.groin_female
      : GAONHAE_COMPONENT_IDS.groin_male;
    const componentIds = [GAONHAE_COMPONENT_IDS.arm, GAONHAE_COMPONENT_IDS.shin, groinId];
    const { data: prods } = await supabase
      .from('products')
      .select('id, name, base_price')
      .in('id', componentIds);
    const targetInc = 174.40 * qty;
    const items = (prods || []).map((p: any) => {
      // Groin component selection is keyed by sentinel, not by product id
      const sel = p.id === groinId ? groinSel : selections?.[p.id];
      return {
        product_id: p.id,
        description: p.name,
        quantity: qty,
        unit_price: Number(p.base_price || 0),
        size_variant: variantLabel(sel),
        metadata: sel ? { size: sel.size, color: sel.color, gender: sel.gender } : undefined,
      };
    });
    const sumEx = items.reduce((s, it) => s + it.unit_price * it.quantity, 0);
    const targetEx = 160.00 * qty;
    const adjustment = Number((targetEx - sumEx).toFixed(2));
    return { items, adjustment, targetInc };
  }
  // adidas_set
  const componentIds = [ADIDAS_COMPONENT_IDS.chestguard, ADIDAS_COMPONENT_IDS.headgear];
  const { data: prods } = await supabase
    .from('products')
    .select('id, name, base_price')
    .in('id', componentIds);
  const targetInc = 284.30 * qty;
  const items = (prods || []).map((p: any) => {
    const sel = selections?.[p.id];
    return {
      product_id: p.id,
      description: p.name,
      quantity: qty,
      unit_price: Number(p.base_price || 0),
      size_variant: variantLabel(sel),
      metadata: sel ? { size: sel.size, color: sel.color } : undefined,
    };
  });
  const sumEx = items.reduce((s, it) => s + it.unit_price * it.quantity, 0);
  const targetEx = 260.83 * qty;
  const adjustment = Number((targetEx - sumEx).toFixed(2));
  return { items, adjustment, targetInc };
};

export const createInvoiceForPurchase = async (
  purchase: GuardsPurchaseRow,
  studentId: string,
): Promise<string> => {
  const { createInvoice } = await import('@/services/invoiceService');
  const cart = (purchase.items || []) as GuardsCartItem[];
  const selections = purchase.variant_selections || {};
  const allItems: Array<{
    product_id: string;
    description: string;
    quantity: number;
    unit_price: number;
    size_variant?: string | undefined;
    metadata?: Record<string, any> | undefined;
  }> = [];
  let totalAdjustment = 0;
  for (const ci of cart) {
    const res = await buildLinesForKey(ci.key, ci.qty || 1, purchase.gender, selections, ci);
    allItems.push(...res.items);
    totalAdjustment += res.adjustment;
  }
  // If sum of components differs from target, add an adjustment line.
  if (Math.abs(totalAdjustment) >= 0.01) {
    // Use a real product if available, otherwise a no-product description-only line is not supported by schema.
    // Try to find an "Adjustment" / "Discount" placeholder product; fall back to first cart product to satisfy NOT NULL product_id.
    const { data: adjProd } = await supabase
      .from('products')
      .select('id, name')
      .or('name.ilike.%adjustment%,name.ilike.%bundle discount%')
      .limit(1);
    const adjProductId = (adjProd && adjProd[0]?.id) || allItems[0]?.product_id;
    if (adjProductId) {
      allItems.push({
        product_id: adjProductId,
        description: totalAdjustment >= 0
          ? 'Protection Set bundle adjustment'
          : 'Protection Set bundle discount',
        quantity: 1,
        unit_price: totalAdjustment,
      });
    }
  }

  const invoice = await createInvoice({
    student_id: studentId,
    branch_id: purchase.branch_id || undefined,
    tax_included: false, // base_prices are ex-GST; GST will be added by createInvoice
    notes: `Created from guards purchase ${purchase.reference_number || purchase.id}`,
    internal_notes: `Payment via ${purchase.payment_method}. Proof: ${purchase.proof_url || 'n/a'}`,
    items: allItems,
  });

  // The payment row (and paid status) is added by the guards_purchases trigger once the order is linked.

  // Persist link on purchase (the invoice-items trigger also links it server-side).
  const { error: linkErr } = await supabase
    .from('guards_purchases')
    .update({
      matched_student_id: studentId,
      invoice_id: invoice.id,
      sale_status: 'verified',
    } as any)
    .eq('id', purchase.id);
  if (linkErr) {
    const { data: linked } = await supabase.from('guards_purchases').select('invoice_id').eq('id', purchase.id).maybeSingle();
    if ((linked as any)?.invoice_id !== invoice.id) throw new Error(`Invoice created but order link failed: ${linkErr.message}`);
  }

  // Remember the purchase email on the student so future submissions match.
  await supabase
    .rpc('remember_guards_purchase_email' as any, { p_purchase_id: purchase.id })
    .then(() => undefined, () => undefined);

  return invoice.id;
};

export const adminDeleteGuardsPurchase = async (id: string) => {
  const { error } = await supabase.rpc('admin_delete_guards_purchase' as any, { p_id: id });
  if (error) throw error;
};

export const getGuardsPurchaseDeleteContext = async (id: string) => {
  const { data, error } = await supabase.rpc('admin_guards_purchase_delete_context' as any, { p_id: id });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    student_matched: !!row?.student_matched,
    student_name: (row?.student_name ?? null) as string | null,
    invoice_number: (row?.invoice_number ?? null) as string | null,
  };
};

/**
 * Replace the proof file on a guards purchase row.
 */
export const adminReplaceGuardsProof = async (
  id: string,
  file: File,
  branchId: string | null,
): Promise<string> => {
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `public-guards/${branchId || 'unknown'}/edit_${Date.now()}_proof.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('payment-proofs')
    .upload(path, file, { upsert: false, contentType: file.type });
  if (upErr) throw new Error(`Proof upload failed: ${upErr.message}`);
  const { data: signed } = await supabase.storage
    .from('payment-proofs')
    .createSignedUrl(path, 60 * 60 * 24 * 365 * 5);
  const url = signed?.signedUrl ?? path;
  const { error: updErr } = await supabase.rpc('admin_replace_guards_proof' as any, {
    p_id: id,
    p_proof_url: url,
  });
  if (updErr) throw updErr;
  return url;
};
