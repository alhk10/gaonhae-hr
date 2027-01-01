import { describe, expect, it } from "vitest";
import { ApprovalCard } from "@/lib/api-schemas/approvals";
import { decisionProblem, invoiceDeletionCard, overpaymentCard, shortageCard, sortCards, paymentDeletionCard, autoPaymentCard } from "./cards";

const uuid = "11111111-2222-3333-4444-555555555555";

describe("approval cards", () => {
  it("shows an overpayment with invoice total, paid and the overpaid amount", () => {
    const c = overpaymentCard({ id: uuid, student_id: uuid, student_name: "HONG YI LUCAS TAN", invoice_id: uuid, invoice_number: "INV-202612-0335", branch_name: "Jurong West", country: "Singapore", invoice_total: 501.4, paid_total: 501.4, amount: 40, created_at: "2026-12-19T02:12:00Z" });
    expect(ApprovalCard.parse(c).money).toEqual([
      { label: "Invoice total", amount: 501.4, strong: false },
      { label: "Paid", amount: 501.4, strong: false },
      { label: "Overpaid", amount: 40, strong: true },
    ]);
    expect(c.group).toBe("invoices");
    expect(c.actions.map((a) => a.id)).toEqual(["resolve", "reject"]);
  });
  it("includes proof and combined allocations on a scan overpayment phone card", () => {
    const c = overpaymentCard({ id: uuid, invoice_total: 583.15, paid_total: 583.15, proof_amount: 583.15, allocated_total: 572.25, amount: 10.9, origin: "proof_scan" });
    expect(ApprovalCard.parse(c).money.find((m) => m.label === "Proof shows")?.amount).toBe(583.15);
    expect(c.money.find((m) => m.label === "Transfer allocated")?.amount).toBe(572.25);
    expect(c.money.find((m) => m.label === "Overpaid")?.amount).toBe(10.9);
  });
  it("offers the three shortage decisions", () => {
    const c = shortageCard({ payment_id: uuid, invoice_number: "INV-202612-0552", amount: 397.85, scanned_amount: 379.85, shortfall: 18, balance_due: 18, country: "Singapore" });
    expect(c.actions.map((a) => a.id)).toEqual(["confirm_full", "accept_scanned", "reject"]);
    expect(c.money.find((m) => m.strong)).toEqual({ label: "Short by", amount: 18, strong: true });
  });
  it("offers 'no refund' on an invoice deletion only when money was paid", () => {
    expect(invoiceDeletionCard({ id: uuid, invoice_total: 100 }, 0).actions.map((a) => a.id)).toEqual(["approve_refund", "reject"]);
    expect(invoiceDeletionCard({ id: uuid, invoice_total: 100 }, 60).actions.map((a) => a.id)).toEqual(["approve_refund", "approve_no_refund", "reject"]);
  });
  it("shows the staff refund choice while keeping both superadmin decisions", () => {
    const c = invoiceDeletionCard({ id: uuid, invoice_total: 100, requested_refund_choice: "none" }, 60);
    expect(c.details).toEqual([{ label: "Staff choice", value: "Cancel & no refund" }]);
    expect(c.actions.map((a) => a.id)).toEqual(["approve_refund", "approve_no_refund", "reject"]);
  });
  it("keeps saved names and numbers after an invoice is removed, without inventing an invoice link", () => {
    const c = invoiceDeletionCard({ id: uuid, invoice_id: null, student_id: uuid, student_name: "SAVED STUDENT", invoice_number: "INV-TEST", invoice_total: 100 }, null);
    expect(c.studentId).toBe(uuid);
    expect(c.studentName).toBe("SAVED STUDENT");
    expect(c.invoiceNumber).toBe("INV-TEST");
    expect(c.invoiceId).toBeNull();
    expect(c.money[0]?.amount).toBe(100);
  });
  it("uses live student or customer names before saved details", () => {
    const c = invoiceDeletionCard({ id: uuid, student_name: "OLD", invoices: { customer_name: "REAL CUSTOMER", invoice_number: "INV-LIVE" } }, 0);
    expect(c.studentName).toBe("REAL CUSTOMER");
    expect(c.invoiceNumber).toBe("INV-LIVE");
    expect(invoiceDeletionCard({ id: uuid, invoices: { student_id: uuid, students: { first_name: "LIVE", last_name: "STUDENT" } } }, 0).studentName).toBe("LIVE STUDENT");
  });
  it("passes the shortage student's identity through to the phone card", () => {
    expect(shortageCard({ payment_id: uuid, student_id: uuid, student_name: "SHORT STUDENT" }).studentId).toBe(uuid);
  });
  it("keeps payment deletion approval on the website", () => {
    const c = paymentDeletionCard({ id: uuid, payments: { amount: 50 } });
    expect(c.actions.map((a) => a.id)).toEqual(["reject"]);
    expect(c.websiteOnly).toBeTruthy();
  });
  it("orders cards by the website's groups, newest first", () => {
    const a = autoPaymentCard({ id: "1", verified_at: "2026-12-19T01:00:00Z" });
    const b = overpaymentCard({ id: uuid, created_at: "2026-12-18T01:00:00Z" });
    const c = overpaymentCard({ id: "x", created_at: "2026-12-19T01:00:00Z" });
    expect(sortCards([a, b, c]).map((x) => x.key)).toEqual([c.key, b.key, a.key]);
  });
});

describe("decision rules", () => {
  it("refuses decisions the app does not offer", () => {
    expect(decisionProblem({ kind: "payment_deletion", action: "approve" })).toBeTruthy();
    expect(decisionProblem({ kind: "invoice_action", action: "approve" })).toBeTruthy();
    expect(decisionProblem({ kind: "unknown", action: "seen" })).toBeTruthy();
  });
  it("needs a reason to reject an overpayment and a target to resolve one", () => {
    expect(decisionProblem({ kind: "overpayment", action: "reject", reason: " " })).toBe("Add a reason.");
    expect(decisionProblem({ kind: "overpayment", action: "reject", reason: "Edit invoice instead" })).toBeNull();
    expect(decisionProblem({ kind: "overpayment", action: "resolve" })).toBe("Choose where the money goes.");
    expect(decisionProblem({ kind: "overpayment", action: "resolve", choice: `student:${uuid}` })).toBeNull();
    expect(decisionProblem({ kind: "overpayment", action: "resolve", choice: `invoice:${uuid}` })).toBeNull();
  });
  it("allows the simple decisions", () => {
    expect(decisionProblem({ kind: "payment_shortage", action: "accept_scanned" })).toBeNull();
    expect(decisionProblem({ kind: "invoice_deletion", action: "approve_no_refund" })).toBeNull();
    expect(decisionProblem({ kind: "notification_payment", action: "seen" })).toBeNull();
  });
});
