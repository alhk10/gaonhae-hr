import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const CasualEmployees = lazy(() => import("@/pages/CasualEmployees"));

export const Route = createFileRoute("/casual-employees")({
  component: () => (
    <ProtectedRoute permission="employees"><CasualEmployees /></ProtectedRoute>
  ),
});
