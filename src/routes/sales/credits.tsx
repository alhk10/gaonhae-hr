import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const CreditManagement = lazy(() => import("@/pages/sales/CreditManagement"));

export const Route = createFileRoute("/sales/credits")({
  component: () => (
    <SalesRoute><CreditManagement /></SalesRoute>
  ),
});
