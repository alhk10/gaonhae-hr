// Turns each approval list's rows into the one card shape the phone app shows. Pure: no database access.
import type { ApprovalCardData } from "@/lib/api-schemas/approvals";
import { invoiceRefundChoiceLabel } from "@/utils/invoiceRefundChoice";

type Row = Record<string, any>;
type Action = ApprovalCardData["actions"][number];

export const WEBSITE_ONLY = "This decision runs several linked steps, so it is made on the website for now.";

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const text = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
export const currencyOf = (country: unknown) => (String(country || "").toLowerCase().startsWith("au") ? "AUD" : "SGD");
const fullName = (s: Row | null | undefined) => (s ? `${s["first_name"] || ""} ${s["last_name"] || ""}`.trim() || null : null);
const act = (id: string, label: string, style: string, extra: Partial<Action> = {}): Action =>
  ({ id, label, style, needsReason: false, needsChoice: false, ...extra });

const base = (kind: string, id: unknown, group: string, title: string): ApprovalCardData => ({
  key: `${kind}:${id}`, kind, id: String(id), group, title, summary: "",
  studentId: null, studentName: null, invoiceId: null, invoiceNumber: null, branch: null,
  requestedBy: null, requestedAt: null, currency: "SGD", money: [], details: [], note: null, actions: [], websiteOnly: null,
});

const ORIGIN: Record<string, string> = { auto_scan: "Auto check", invoice_edit: "Invoice edit", proof_scan: "Proof check" };

export function overpaymentCard(r: Row): ApprovalCardData {
  return {
    ...base("overpayment", r["id"], "invoices", "Overpayment"),
    summary: "Decide where the extra money goes: credit this student, a sibling, or another invoice.",
    studentId: text(r["student_id"]), studentName: text(r["student_name"]) || "Student",
    invoiceId: text(r["invoice_id"]), invoiceNumber: text(r["invoice_number"]), branch: text(r["branch_name"]),
    requestedBy: ORIGIN[String(r["origin"])] || "Staff request", requestedAt: text(r["created_at"]),
    currency: currencyOf(r["country"]),
    money: [
      { label: "Invoice total", amount: num(r["invoice_total"]), strong: false },
      { label: "Paid", amount: num(r["paid_total"]), strong: false },
      ...(r["proof_amount"] != null ? [
        { label: "Proof shows", amount: num(r["proof_amount"]), strong: false },
        { label: "Transfer allocated", amount: num(r["allocated_total"]), strong: false },
      ] : []),
      { label: "Overpaid", amount: num(r["amount"]), strong: true },
    ],
    note: text(r["note"] ?? r["reason"]),
    actions: [
      act("resolve", "Resolve", "primary", { needsChoice: true }),
      act("reject", "Reject", "destructive", { needsReason: true }),
    ],
  };
}

export function shortageCard(r: Row): ApprovalCardData {
  return {
    ...base("payment_shortage", r["payment_id"], "payments", "Payment shortage"),
    summary: "The payment proof shows less than the amount recorded.",
    studentId: text(r["student_id"]), studentName: text(r["student_name"]), invoiceId: text(r["invoice_id"]), invoiceNumber: text(r["invoice_number"]),
    branch: text(r["branch_name"]), requestedAt: text(r["created_at"]), currency: currencyOf(r["country"]),
    money: [
      { label: "Recorded", amount: num(r["amount"]), strong: false },
      { label: "Proof shows", amount: num(r["scanned_amount"]), strong: false },
      { label: "Short by", amount: num(r["shortfall"]), strong: true },
      { label: "Invoice balance", amount: num(r["balance_due"]), strong: false },
    ],
    details: r["payment_method"] ? [{ label: "Method", value: String(r["payment_method"]) }] : [],
    actions: [
      act("confirm_full", "Confirm full", "primary"),
      act("accept_scanned", "Accept scanned", "secondary"),
      act("reject", "Reject", "destructive"),
    ],
  };
}

export function invoiceDeletionCard(r: Row, paid: number | null): ApprovalCardData {
  const inv = r["invoices"] as Row | null;
  const total = num(inv?.["total_amount"] ?? r["invoice_total"]);
  return {
    ...base("invoice_deletion", r["id"], "invoices", "Delete invoice"),
    summary: "Staff asked to delete this invoice.",
    studentId: text(inv?.["student_id"] ?? r["student_id"]), studentName: fullName(inv?.["students"]) || text(inv?.["customer_name"] ?? r["student_name"]),
    invoiceId: text(r["invoice_id"]), invoiceNumber: text(inv?.["invoice_number"] ?? r["invoice_number"]),
    requestedBy: text(r["requested_by_email"] ?? r["requested_by"]), requestedAt: text(r["created_at"]),
    money: [
      { label: "Invoice total", amount: total, strong: false },
      ...(paid === null ? [] : [{ label: "Paid so far", amount: paid, strong: true }]),
    ],
    note: text(r["reason"]),
    details: [{ label: "Staff choice", value: invoiceRefundChoiceLabel(r["requested_refund_choice"]) }],
    actions: paid !== null && paid > 0
      ? [
          act("approve_refund", "Delete & credit", "primary"),
          act("approve_no_refund", "Delete, no refund", "secondary"),
          act("reject", "Reject", "destructive"),
        ]
      : [act("approve_refund", "Delete", "primary"), act("reject", "Reject", "destructive")],
  };
}

export function paymentDeletionCard(r: Row): ApprovalCardData {
  const pay = r["payments"] as Row | null;
  const inv = pay?.["invoices"] as Row | null;
  return {
    ...base("payment_deletion", r["id"], "payments", "Delete payment"),
    summary: "Staff asked to delete this payment.",
    studentId: text(inv?.["student_id"]), studentName: fullName(inv?.["students"]) || "Unknown student",
    invoiceId: text(pay?.["invoice_id"]), invoiceNumber: text(inv?.["invoice_number"]),
    requestedBy: text(r["requested_by_email"] ?? r["requested_by"]), requestedAt: text(r["created_at"]),
    money: [{ label: "Payment", amount: num(pay?.["amount"]), strong: true }],
    details: pay?.["payment_number"] ? [{ label: "Payment no.", value: String(pay["payment_number"]) }] : [],
    note: text(r["reason"]),
    actions: [act("reject", "Reject", "destructive")],
    websiteOnly: "Approving deletes the payment and recalculates the invoice, so approve on the website. You can reject here.",
  };
}

export function discountCard(r: Row): ApprovalCardData {
  return {
    ...base("invoice_discount", r["id"], "invoices", "Discount approval"),
    summary: "A new invoice is waiting because its discount needs approval.",
    studentName: text(r["student_name"]), branch: text(r["branch_name"]),
    requestedBy: text(r["requested_by_email"] ?? r["requested_by"]), requestedAt: text(r["created_at"]),
    money: [
      { label: "Invoice total", amount: num(r["total_amount"]), strong: false },
      { label: "Discount", amount: num(r["total_discount"]), strong: true },
    ],
    details: [{ label: "Items", value: String(num(r["item_count"])) }],
    note: text(r["approval_reason"]),
    actions: [act("reject", "Reject", "destructive", { needsReason: true })],
    websiteOnly: "Approving creates the invoice, so approve on the website. You can reject here.",
  };
}

const ACTION_TITLES: Record<string, string> = {
  edit: "Adjust invoice", adjust: "Adjust invoice", cancel: "Cancel invoice", delete: "Delete invoice",
  refund: "Refund items", item_refund: "Refund items", payment_amount: "Change payment amount", credit_refund: "Refund credit",
};

export function invoiceActionCard(r: Row): ApprovalCardData {
  const data = (r["request_data"] || {}) as Row;
  const type = String(r["action_type"] || "request");
  return {
    ...base("invoice_action", r["id"], "invoices", ACTION_TITLES[type] || type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())),
    summary: "Staff asked for a change to this invoice.",
    studentName: text(r["student_name"]), invoiceId: text(r["invoice_id"]), invoiceNumber: text(r["invoice_number"]),
    requestedBy: text(r["requested_by_email"] ?? r["requested_by"]), requestedAt: text(r["created_at"]),
    note: text(data["reason"] ?? data["notes"] ?? data["note"]),
    details: type === "cancellation"
      ? [{ label: "Staff choice", value: invoiceRefundChoiceLabel(data["requested_refund_choice"]) }]
      : [],
    websiteOnly: WEBSITE_ONLY,
  };
}

export function paymentVerificationCard(r: Row, branches: Record<string, Row>): ApprovalCardData {
  const inv = r["invoices"] as Row | null;
  const branch = inv?.["branch_id"] ? branches[String(inv["branch_id"])] : undefined;
  const scanned = r["proof_scan_amount"];
  return {
    ...base("payment_verification", r["id"], "payments", "Verify payment"),
    summary: r["payment_method"] === "credit" ? "A credit payment is waiting to be verified." : "A payment with proof is waiting to be verified.",
    studentId: text(inv?.["student_id"] ?? r["student_id"]), studentName: fullName(inv?.["students"]) || text(inv?.["customer_name"] ?? r["student_name"]),
    invoiceId: text(r["invoice_id"]), invoiceNumber: text(inv?.["invoice_number"]),
    branch: text(branch?.["name"]), requestedAt: text(r["created_at"] ?? r["payment_date"]), currency: currencyOf(branch?.["country"]),
    money: [
      { label: "Invoice total", amount: num(inv?.["total_amount"]), strong: false },
      { label: "Payment", amount: num(r["amount"]), strong: true },
      ...(scanned === null || scanned === undefined ? [] : [{ label: "Proof shows", amount: num(scanned), strong: false }]),
    ],
    details: [
      ...(r["payment_number"] ? [{ label: "Payment no.", value: String(r["payment_number"]) }] : []),
      ...(r["payment_method"] ? [{ label: "Method", value: String(r["payment_method"]) }] : []),
      ...(r["reference_number"] ? [{ label: "Reference", value: String(r["reference_number"]) }] : []),
    ],
    note: text(r["notes"]),
    websiteOnly: WEBSITE_ONLY,
  };
}

const VERIFIED_BY = (v: string) => (v === "auto_scan" ? "screenshot scan" : v === "guards order" ? "uniform order" : "bank email");

export function autoPaymentCard(r: Row): ApprovalCardData {
  return {
    ...base("notification_payment", r["id"], "notifications", "Auto-verified payment"),
    summary: `${r["payment_number"] || "Payment"}${r["method"] ? ` (${r["method"]})` : ""} was verified automatically by ${VERIFIED_BY(String(r["verified_by"] || ""))}.`,
    studentId: text(r["student_id"]), studentName: text(r["student_name"]) || "Student",
    invoiceId: text(r["invoice_id"]), invoiceNumber: text(r["invoice_number"]), branch: text(r["branch_name"]),
    requestedAt: text(r["verified_at"]), currency: currencyOf(r["country"]),
    money: [
      { label: "Invoice total", amount: num(r["invoice_total"]), strong: false },
      { label: "Paid", amount: num(r["amount"]), strong: true },
      ...(r["scanned"] === null || r["scanned"] === undefined ? [] : [{ label: "Proof shows", amount: num(r["scanned"]), strong: false }]),
    ],
    actions: [act("seen", "Mark as seen", "primary")],
  };
}

export function callbackCard(r: Row): ApprovalCardData {
  const about = r["type"] ? ` about ${String(r["type"]).replace(/_/g, " ")}` : "";
  return {
    ...base("notification_callback", r["id"], "notifications", "Callback request"),
    summary: `Call back${about}${r["preferred_time"] ? ` (${r["preferred_time"]})` : ""}.`,
    studentId: text(r["student_id"]), studentName: text(r["name"]), branch: text(r["branch_name"]),
    requestedAt: text(r["created_at"]),
    details: [
      ...(r["phone"] ? [{ label: "Phone", value: String(r["phone"]) }] : []),
      ...(r["email"] ? [{ label: "Email", value: String(r["email"]) }] : []),
      ...(r["status"] ? [{ label: "Status", value: String(r["status"]) }] : []),
    ],
    actions: [act("seen", "Mark as seen", "primary")],
  };
}

/** The website's group order, then newest first inside a group. */
export const GROUP_ORDER = ["students", "staff", "invoices", "payments", "submissions", "messages", "notifications", "inventory"];
export function sortCards(cards: ApprovalCardData[]): ApprovalCardData[] {
  const rank = (g: string) => { const i = GROUP_ORDER.indexOf(g); return i < 0 ? GROUP_ORDER.length : i; };
  return [...cards].sort((a, b) => rank(a.group) - rank(b.group) || String(b.requestedAt || "").localeCompare(String(a.requestedAt || "")));
}

/** What each kind may be asked to do, and what it needs; anything else is refused before the database is touched. */
const ALLOWED: Record<string, Record<string, { reason?: boolean; choice?: boolean }>> = {
  overpayment: { resolve: { choice: true }, reject: { reason: true } },
  payment_shortage: { confirm_full: {}, accept_scanned: {}, reject: {} },
  invoice_deletion: { approve_refund: {}, approve_no_refund: {}, reject: {} },
  payment_deletion: { reject: {} },
  invoice_discount: { reject: { reason: true } },
  notification_payment: { seen: {} },
  notification_callback: { seen: {} },
};

export function decisionProblem(input: { kind: string; action: string; reason?: string | undefined; choice?: string | undefined }): string | null {
  const rule = ALLOWED[input.kind]?.[input.action];
  if (!rule) return "This decision is not available in the app.";
  if (rule.reason && !input.reason?.trim()) return "Add a reason.";
  if (rule.choice && !/^(student|invoice):[0-9a-f-]{36}$/i.test(input.choice || "")) return "Choose where the money goes.";
  return null;
}
