import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const SalesSettings = lazy(() => import("@/pages/sales/SalesSettings"));

export const Route = createFileRoute("/sales/settings")({
  component: () => (
    <SalesRoute><SalesSettings /></SalesRoute>
  ),
});
