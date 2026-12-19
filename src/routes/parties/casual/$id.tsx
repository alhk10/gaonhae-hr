import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const CasualEmployeeDetails = lazy(() => import("@/pages/parties/CasualEmployeeDetails"));

export const Route = createFileRoute("/parties/casual/$id")({
  component: () => (
    <ProtectedRoute permission="employees"><CasualEmployeeDetails /></ProtectedRoute>
  ),
});
