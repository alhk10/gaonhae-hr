import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const GradingManagement = lazy(() => import("@/pages/sales/GradingManagement"));

export const Route = createFileRoute("/sales/grading")({
  component: () => (
    <SalesRoute><GradingManagement /></SalesRoute>
  ),
});
