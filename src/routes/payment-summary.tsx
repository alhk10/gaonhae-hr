import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { PayrollRoute } from "@/components/auth/lazyRouteWrappers";

const PaymentSummary = lazy(() => import("@/pages/PaymentSummary"));

export const Route = createFileRoute("/payment-summary")({
  component: () => (
    <PayrollRoute permission="payroll"><PaymentSummary /></PayrollRoute>
  ),
});
