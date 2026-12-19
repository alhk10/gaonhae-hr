import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const SalesDashboard = lazy(() => import("@/pages/sales/SalesDashboard"));

export const Route = createFileRoute("/sales/")({
  component: () => (
    <SalesRoute><SalesDashboard /></SalesRoute>
  ),
});
