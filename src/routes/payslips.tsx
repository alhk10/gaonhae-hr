import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const Payslips = lazy(() => import("@/pages/Payslips"));

export const Route = createFileRoute("/payslips")({
  component: () => (
    <ProtectedRoute permission="payslips"><Payslips /></ProtectedRoute>
  ),
});
