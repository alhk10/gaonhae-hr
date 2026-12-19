import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const PaymentManagement = lazy(() => import("@/pages/sales/PaymentManagement"));

export const Route = createFileRoute("/sales/payments")({
  component: () => (
    <SalesRoute><PaymentManagement /></SalesRoute>
  ),
});
