import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { PayrollRoute } from "@/components/auth/lazyRouteWrappers";

const PayrollProcessing = lazy(() => import("@/pages/PayrollProcessing"));

export const Route = createFileRoute("/payroll")({
  component: () => (
    <PayrollRoute permission="payroll"><PayrollProcessing /></PayrollRoute>
  ),
});
