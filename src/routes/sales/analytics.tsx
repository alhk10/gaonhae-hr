import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const SalesAnalytics = lazy(() => import("@/pages/sales/SalesAnalytics"));

export const Route = createFileRoute("/sales/analytics")({
  component: () => (
    <SalesRoute><SalesAnalytics /></SalesRoute>
  ),
});
