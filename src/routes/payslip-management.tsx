import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { PayrollRoute } from "@/components/auth/lazyRouteWrappers";

const PayslipManagement = lazy(() => import("@/pages/PayslipManagement"));

export const Route = createFileRoute("/payslip-management")({
  component: () => (
    <PayrollRoute><PayslipManagement /></PayrollRoute>
  ),
});
