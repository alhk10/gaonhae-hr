// Schemas of the superadmin approvals operations the phone app calls. Client-safe: imports no server module.
import { z } from "zod/v4";

export const ApprovalAction = z.object({
  id: z.string(),
  label: z.string(),
  // "primary" | "secondary" | "destructive"
  style: z.string(),
  needsReason: z.boolean(),
  // The action needs one of the options from getApprovalOptions.
  needsChoice: z.boolean(),
});

export const ApprovalCard = z.object({
  key: z.string(),
  kind: z.string(),
  id: z.string(),
  // One of the website's approval groups: students, staff, invoices, payments, submissions, messages, notifications, inventory.
  group: z.string(),
  title: z.string(),
  summary: z.string(),
  studentId: z.string().nullable(),
  studentName: z.string().nullable(),
  invoiceId: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  branch: z.string().nullable(),
  requestedBy: z.string().nullable(),
  requestedAt: z.string().nullable(),
  currency: z.string(),
  money: z.array(z.object({ label: z.string(), amount: z.number(), strong: z.boolean() })),
  details: z.array(z.object({ label: z.string(), value: z.string() })),
  note: z.string().nullable(),
  actions: z.array(ApprovalAction),
  // Set when the decision has to be made on the website; says why in plain words.
  websiteOnly: z.string().nullable(),
});
export type ApprovalCardData = z.input<typeof ApprovalCard>;

export const ApprovalList = z.object({
  cards: z.array(ApprovalCard),
  // Lists that could not be read this time, by title, so the phone can say the deck is incomplete.
  failed: z.array(z.string()),
  // The website's address, for decisions that are made there.
  siteUrl: z.string().nullable(),
});

export const ApprovalOptions = z.object({
  options: z.array(z.object({ id: z.string(), group: z.string(), label: z.string(), detail: z.string().nullable() })),
});

export const DecideInput = z.object({
  kind: z.string().min(1).max(60),
  id: z.string().min(1).max(100),
  action: z.string().min(1).max(60),
  reason: z.string().trim().max(1000).optional(),
  choice: z.string().max(120).optional(),
});
export const DecideOutput = z.object({ ok: z.boolean(), message: z.string() });

export const StudentSummary = z.object({
  id: z.string(),
  name: z.string(),
  status: z.string().nullable(),
  belt: z.string().nullable(),
  branch: z.string().nullable(),
  dateOfBirth: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  credit: z.number(),
  currency: z.string(),
  invoices: z.array(z.object({
    id: z.string(), number: z.string(), issueDate: z.string().nullable(), total: z.number(), balance: z.number(), status: z.string().nullable(),
  })),
});

export const InvoiceSummary = z.object({
  id: z.string(),
  number: z.string(),
  status: z.string().nullable(),
  studentId: z.string().nullable(),
  studentName: z.string().nullable(),
  branch: z.string().nullable(),
  issueDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  currency: z.string(),
  subtotal: z.number(),
  discount: z.number(),
  tax: z.number(),
  total: z.number(),
  paid: z.number(),
  balance: z.number(),
  items: z.array(z.object({ description: z.string(), quantity: z.number(), total: z.number() })),
  payments: z.array(z.object({
    number: z.string().nullable(), date: z.string().nullable(), method: z.string().nullable(), amount: z.number(), status: z.string().nullable(),
  })),
});
