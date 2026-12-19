import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const ApplyLeave = lazy(() => import("@/pages/ApplyLeave"));

export const Route = createFileRoute("/apply-leave")({
  component: () => (
    <ProtectedRoute permission="applyLeave"><ApplyLeave /></ProtectedRoute>
  ),
});
