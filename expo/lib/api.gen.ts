// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface DecideApprovalInput {
  kind: string;
  id: string;
  action: string;
  reason?: string;
  choice?: string;
}
export interface DecideApprovalOutput {
  ok: boolean;
  message: string;
}
export function decideApproval(input: DecideApprovalInput): Promise<DecideApprovalOutput> {
  return api.post<DecideApprovalOutput>(`/api/public/approvals`, input);
}

export interface GetApprovalOptionsInput {
  kind: string;
  id: string;
}
export interface GetApprovalOptionsOutput {
  options: {
    id: string;
    group: string;
    label: string;
    detail: string | null;
  }[];
}
export function getApprovalOptions(input: GetApprovalOptionsInput): Promise<GetApprovalOptionsOutput> {
  return api.get<GetApprovalOptionsOutput>(`/api/public/approvals/options` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetInvoiceSummaryInput {
  id: string;
}
export interface GetInvoiceSummaryOutput {
  id: string;
  number: string;
  status: string | null;
  studentId: string | null;
  studentName: string | null;
  branch: string | null;
  issueDate: string | null;
  dueDate: string | null;
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid: number;
  balance: number;
  items: {
    description: string;
    quantity: number;
    total: number;
  }[];
  payments: {
    number: string | null;
    date: string | null;
    method: string | null;
    amount: number;
    status: string | null;
  }[];
}
export function getInvoiceSummary(input: GetInvoiceSummaryInput): Promise<GetInvoiceSummaryOutput> {
  const { id, ...rest } = input;
  return api.get<GetInvoiceSummaryOutput>(`/api/public/invoices/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetStudentSummaryInput {
  id: string;
}
export interface GetStudentSummaryOutput {
  id: string;
  name: string;
  status: string | null;
  belt: string | null;
  branch: string | null;
  dateOfBirth: string | null;
  phone: string | null;
  email: string | null;
  credit: number;
  currency: string;
  invoices: {
    id: string;
    number: string;
    issueDate: string | null;
    total: number;
    balance: number;
    status: string | null;
  }[];
}
export function getStudentSummary(input: GetStudentSummaryInput): Promise<GetStudentSummaryOutput> {
  const { id, ...rest } = input;
  return api.get<GetStudentSummaryOutput>(`/api/public/students/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListApprovalsInput {
  group?: string;
}
export interface ListApprovalsOutput {
  cards: {
    key: string;
    kind: string;
    id: string;
    group: string;
    title: string;
    summary: string;
    studentId: string | null;
    studentName: string | null;
    invoiceId: string | null;
    invoiceNumber: string | null;
    branch: string | null;
    requestedBy: string | null;
    requestedAt: string | null;
    currency: string;
    money: {
      label: string;
      amount: number;
      strong: boolean;
    }[];
    details: {
      label: string;
      value: string;
    }[];
    note: string | null;
    actions: {
      id: string;
      label: string;
      style: string;
      needsReason: boolean;
      needsChoice: boolean;
    }[];
    websiteOnly: string | null;
  }[];
  failed: string[];
  siteUrl: string | null;
}
export function listApprovals(input: ListApprovalsInput = {}): Promise<ListApprovalsOutput> {
  return api.get<ListApprovalsOutput>(`/api/public/approvals` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}
