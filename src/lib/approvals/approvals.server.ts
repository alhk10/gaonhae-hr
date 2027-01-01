// Reads the superadmin's waiting approvals and runs decisions for the phone app, as the signed-in caller,
// with the same tables and database routines the website's Approval Requests lists use.
import type { SupabaseClient } from "@supabase/supabase-js";

import { apiError } from "@/lib/api-route";
import type { ApprovalCardData } from "@/lib/api-schemas/approvals";

import {
  autoPaymentCard, callbackCard, currencyOf, decisionProblem, discountCard, invoiceActionCard, invoiceDeletionCard,
  overpaymentCard, paymentDeletionCard, paymentVerificationCard, shortageCard, sortCards,
} from "./cards";

type Db = SupabaseClient<any>;
type Row = Record<string, any>;

/** Every operation is for superadmins only; returns the caller's email. */
export async function requireSuperadmin(supabase: Db, request: Request): Promise<string> {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const { data, error } = await supabase.auth.getUser(token);
  const email = data?.user?.email;
  if (error || !email) throw apiError(401, "Sign-in required");
  const { data: ok, error: roleError } = await supabase.rpc("is_superadmin", { user_email: email });
  if (roleError) throw roleError;
  if (!ok) throw apiError(403, "Superadmin only");
  return email;
}

async function rows(title: string, failed: string[], run: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> {
  try {
    const { data, error } = await run();
    if (error) throw error;
    return Array.isArray(data) ? (data as Row[]) : [];
  } catch (e) {
    console.error(`approvals: ${title} failed`, e);
    failed.push(title);
    return [];
  }
}

export async function loadApprovals(supabase: Db): Promise<{ cards: ApprovalCardData[]; failed: string[] }> {
  const failed: string[] = [];
  const [over, short, invDel, payDel, disc, actions, unverified, notif, branchRows] = await Promise.all([
    rows("Overpayments", failed, () => supabase.rpc("admin_overpayment_requests", {})),
    rows("Payment shortages", failed, () => supabase.rpc("admin_list_payment_shortages")),
    rows("Invoice deletions", failed, () => supabase.from("invoice_deletion_requests")
      .select("*, invoices(invoice_number, total_amount, student_id, customer_name, students(first_name, last_name))")
      .eq("status", "pending").order("created_at", { ascending: false })),
    rows("Payment deletions", failed, () => supabase.from("payment_deletion_requests")
      .select("*, payments(payment_number, amount, invoice_id, invoices(invoice_number, student_id, students(first_name, last_name)))")
      .eq("status", "pending").order("created_at", { ascending: false })),
    rows("Discount approvals", failed, () => supabase.from("invoice_discount_approvals")
      .select("id, student_name, branch_name, total_amount, total_discount, item_count, approval_reason, requested_by, requested_by_email, created_at")
      .eq("status", "pending").order("created_at", { ascending: false })),
    rows("Invoice requests", failed, () => supabase.from("invoice_action_requests").select("*")
      .eq("status", "pending").neq("action_type", "overpayment_credit").order("created_at", { ascending: false })),
    rows("Payment verification", failed, () => supabase.from("payments")
      .select("id, amount, payment_number, payment_method, payment_date, created_at, reference_number, notes, invoice_id, proof_scan_amount, invoices!inner(invoice_number, branch_id, student_id, total_amount, students(first_name, last_name))")
      .eq("is_verified", false).or("proof_of_payment_url.not.is.null,payment_method.eq.credit").neq("payment_method", "cash")
      .or("verification_status.is.null,verification_status.eq.pending").order("payment_date", { ascending: false })),
    (async () => {
      try {
        const { data, error } = await supabase.rpc("notifications_list", { p_password: null });
        if (error) throw error;
        return (data || {}) as { auto_payments?: Row[]; callbacks?: Row[] };
      } catch (e) { console.error("approvals: Notifications failed", e); failed.push("Notifications"); return {}; }
    })(),
    rows("Branches", [], () => supabase.from("branches").select("id, name, country")),
  ]);

  const branches: Record<string, Row> = {};
  for (const b of branchRows) branches[String(b["id"])] = b;

  // Paid amounts decide whether "no refund" is offered on an invoice deletion.
  const paid = await Promise.all(invDel.map(async (r) => {
    const { data, error } = await supabase.rpc("invoice_deletion_paid_amount", { p_id: r["id"] });
    return error ? null : Number(data) || 0;
  }));

  // A payment listed under Payment shortages is decided there; a payment has one deletion request shown.
  const shortIds = new Set(short.map((r) => String(r["payment_id"])));
  const seenPay = new Set<string>();
  const payDelOnce = payDel.filter((r) => { const k = String(r["payment_id"]); if (seenPay.has(k)) return false; seenPay.add(k); return true; });

  return {
    failed,
    cards: sortCards([
      ...over.map(overpaymentCard),
      ...short.map(shortageCard),
      ...invDel.map((r, i) => invoiceDeletionCard(r, paid[i] ?? null)),
      ...payDelOnce.map(paymentDeletionCard),
      ...disc.map(discountCard),
      ...actions.map(invoiceActionCard),
      ...unverified.filter((r) => !shortIds.has(String(r["id"]))).map((r) => paymentVerificationCard(r, branches)),
      ...(notif.callbacks || []).map(callbackCard),
      ...(notif.auto_payments || []).map(autoPaymentCard),
    ]),
  };
}

export async function loadOptions(supabase: Db, kind: string, id: string) {
  if (kind !== "overpayment") return { options: [] };
  const { data, error } = await supabase.rpc("admin_overpayment_targets", { p_id: id });
  if (error) throw error;
  const t = (data || {}) as { students?: Row[]; invoices?: Row[] };
  return {
    options: [
      ...(t.students || []).map((s) => ({
        id: `student:${s["id"]}`, group: "Add as credit to",
        label: `${s["name"]}${s["is_self"] ? " (this student)" : " (sibling)"}`, detail: s["branch_name"] ? String(s["branch_name"]) : null,
      })),
      ...(t.invoices || []).map((i) => ({
        id: `invoice:${i["id"]}`, group: "Pay another open invoice",
        label: `${i["invoice_number"]} · ${i["student_name"]}`, detail: `Balance ${Number(i["balance_due"] || 0).toFixed(2)}`,
      })),
    ],
  };
}

export async function decide(
  supabase: Db, email: string,
  input: { kind: string; id: string; action: string; reason?: string | undefined; choice?: string | undefined },
): Promise<{ ok: boolean; message: string }> {
  const problem = decisionProblem(input);
  if (problem) throw apiError(400, problem);
  const { kind, id, action } = input;
  const reason = input.reason?.trim() || null;
  const stamp = { reviewed_by: email, reviewed_at: new Date().toISOString() };
  const done = (r: { error: unknown }, message: string) => { if (r.error) throw r.error; return { ok: true, message }; };

  if (kind === "overpayment") {
    if (action === "reject") return done(await supabase.rpc("admin_resolve_overpayment", { p_id: id, p_action: "reject", p_reason: reason }), "Overpayment rejected");
    const [target, targetId] = (input.choice || "").split(":");
    if (target === "student") return done(await supabase.rpc("admin_resolve_overpayment", { p_id: id, p_action: "credit", p_student_id: targetId, p_reason: reason }), "Added to student credit");
    return done(await supabase.rpc("admin_resolve_overpayment", { p_id: id, p_action: "invoice", p_invoice_id: targetId, p_reason: reason }), "Applied to the invoice");
  }
  if (kind === "payment_shortage") {
    return done(await supabase.rpc("admin_resolve_payment_shortage", { p_payment_id: id, p_action: action }),
      action === "reject" ? "Payment rejected" : action === "accept_scanned" ? "Scanned amount accepted" : "Full amount confirmed");
  }
  if (kind === "invoice_deletion") {
    if (action === "reject") return done(await supabase.from("invoice_deletion_requests").update({ status: "rejected", ...stamp }).eq("id", id).eq("status", "pending"), "Request rejected");
    return done(await supabase.rpc("superadmin_invoice_deletion_approve", { p_id: id, p_refund: action === "approve_refund" }), "Invoice deleted");
  }
  if (kind === "payment_deletion") {
    return done(await supabase.from("payment_deletion_requests").update({ status: "rejected", ...stamp }).eq("id", id).eq("status", "pending"), "Request rejected");
  }
  if (kind === "invoice_discount") {
    return done(await supabase.from("invoice_discount_approvals").update({ status: "rejected", rejection_reason: reason, ...stamp }).eq("id", id).eq("status", "pending"), "Discount rejected");
  }
  if (kind === "notification_payment") return done(await supabase.rpc("notifications_mark_seen", { p_kind: "auto_payment", p_ref_id: id, p_password: null }), "Marked as seen");
  if (kind === "notification_callback") return done(await supabase.rpc("notifications_mark_seen", { p_kind: "callback", p_ref_id: id, p_password: null }), "Marked as seen");
  throw apiError(400, "This decision is not available in the app.");
}

export async function loadStudent(supabase: Db, id: string) {
  const { data: s, error } = await supabase.from("students")
    .select("id, first_name, last_name, status, current_belt, branch_id, date_of_birth, phone, email").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!s) throw apiError(404, "Student not found");
  const [branch, credits, invoices] = await Promise.all([
    s.branch_id ? supabase.from("branches").select("name, country").eq("id", s.branch_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("student_credits").select("amount").eq("student_id", id),
    supabase.from("invoices").select("id, invoice_number, issue_date, total_amount, balance_due, status")
      .eq("student_id", id).order("issue_date", { ascending: false }).limit(12),
  ]);
  const cents = (credits.data || []).reduce((sum: number, c: Row) => sum + Math.round(Number(c["amount"] || 0) * 100), 0);
  return {
    id: s.id, name: `${s.first_name || ""} ${s.last_name || ""}`.trim(), status: s.status ?? null, belt: s.current_belt ?? null,
    branch: (branch.data as Row | null)?.["name"] ?? null, dateOfBirth: s.date_of_birth ?? null, phone: s.phone ?? null, email: s.email ?? null,
    credit: cents / 100, currency: currencyOf((branch.data as Row | null)?.["country"]),
    invoices: (invoices.data || []).map((i: Row) => ({
      id: String(i["id"]), number: String(i["invoice_number"] || ""), issueDate: i["issue_date"] ?? null,
      total: Number(i["total_amount"] || 0), balance: Number(i["balance_due"] || 0), status: i["status"] ?? null,
    })),
  };
}

export async function loadInvoice(supabase: Db, id: string) {
  const { data: inv, error } = await supabase.from("invoices")
    .select("id, invoice_number, status, student_id, branch_id, issue_date, due_date, subtotal, discount_amount, tax_amount, total_amount, amount_paid, balance_due, customer_name, students(first_name, last_name)")
    .eq("id", id).maybeSingle();
  if (error) throw error;
  if (!inv) throw apiError(404, "Invoice not found");
  const i = inv as Row;
  const [branch, items, payments] = await Promise.all([
    i["branch_id"] ? supabase.from("branches").select("name, country").eq("id", i["branch_id"]).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("invoice_items").select("description, quantity, total_amount, created_at").eq("invoice_id", id).order("created_at"),
    supabase.from("payments").select("payment_number, payment_date, payment_method, amount, verification_status").eq("invoice_id", id).order("payment_date"),
  ]);
  const st = i["students"] as Row | null;
  return {
    id: String(i["id"]), number: String(i["invoice_number"] || ""), status: i["status"] ?? null,
    studentId: i["student_id"] ?? null,
    studentName: st ? `${st["first_name"] || ""} ${st["last_name"] || ""}`.trim() : i["customer_name"] ?? null,
    branch: (branch.data as Row | null)?.["name"] ?? null, issueDate: i["issue_date"] ?? null, dueDate: i["due_date"] ?? null,
    currency: currencyOf((branch.data as Row | null)?.["country"]),
    subtotal: Number(i["subtotal"] || 0), discount: Number(i["discount_amount"] || 0), tax: Number(i["tax_amount"] || 0),
    total: Number(i["total_amount"] || 0), paid: Number(i["amount_paid"] || 0), balance: Number(i["balance_due"] || 0),
    items: (items.data || []).map((x: Row) => ({ description: String(x["description"] || ""), quantity: Number(x["quantity"] || 0), total: Number(x["total_amount"] || 0) })),
    payments: (payments.data || []).map((p: Row) => ({
      number: p["payment_number"] ?? null, date: p["payment_date"] ?? null, method: p["payment_method"] ?? null,
      amount: Number(p["amount"] || 0), status: p["verification_status"] ?? null,
    })),
  };
}
