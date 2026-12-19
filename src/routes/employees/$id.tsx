import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const EmployeeDetails = lazy(() => import("@/pages/EmployeeDetails"));

export const Route = createFileRoute("/employees/$id")({
  component: () => (
    <ProtectedRoute permission="employees"><EmployeeDetails /></ProtectedRoute>
  ),
});
