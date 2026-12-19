import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { PayrollRoute } from "@/components/auth/lazyRouteWrappers";

const IncrementPlanning = lazy(() => import("@/pages/IncrementPlanning"));

export const Route = createFileRoute("/increment-planning")({
  component: () => (
    <PayrollRoute permission="payroll"><IncrementPlanning /></PayrollRoute>
  ),
});
