import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const LeaveManagement = lazy(() => import("@/pages/LeaveManagement"));

export const Route = createFileRoute("/leave-management")({
  component: () => (
    <ProtectedRoute permission="leaveManagement"><LeaveManagement /></ProtectedRoute>
  ),
});
