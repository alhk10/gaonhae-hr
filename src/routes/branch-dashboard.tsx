import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const BranchDashboardPage = lazy(() => import("@/pages/BranchDashboardPage"));

export const Route = createFileRoute("/branch-dashboard")({
  component: () => (
    <ProtectedRoute><BranchDashboardPage /></ProtectedRoute>
  ),
});
