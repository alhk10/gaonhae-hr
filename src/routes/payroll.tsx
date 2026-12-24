import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const PayrollProcessing = lazy(() => import("@/components/payroll/PayrollRunWorkspace"));

export const Route = createFileRoute("/payroll")({
  validateSearch: (s: Record<string, unknown>): { period?: string; kind?: string; run?: string; stage?: number; view?: 'year' } => ({ ...(typeof s["period"] === "string" ? { period: s["period"] } : {}), ...(typeof s["kind"] === "string" ? { kind: s["kind"] } : {}), ...(typeof s["run"] === "string" ? { run: s["run"] } : {}), ...(s["view"] === "year" ? { view: "year" as const } : {}), ...(s["stage"] != null ? { stage: Number(s["stage"]) || 0 } : {}) }),
  head: () => ({ meta: [{ title: "Payroll | Gaonhae" }, { name: "description", content: "Review employee payroll, leave, claims and CPF." }, { property: "og:title", content: "Gaonhae payroll" }, { property: "og:description", content: "Protected employee payroll review." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: () => (
    <ProtectedRoute permission="payroll"><PayrollProcessing /></ProtectedRoute>
  ),
});
