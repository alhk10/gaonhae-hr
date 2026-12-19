import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const Employees = lazy(() => import("@/pages/Employees"));

export const Route = createFileRoute("/employees/")({
  component: () => (
    <ProtectedRoute permission="employees"><Employees /></ProtectedRoute>
  ),
});
