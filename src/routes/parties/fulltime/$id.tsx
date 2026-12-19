import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const FulltimeEmployeeDetails = lazy(() => import("@/pages/parties/FulltimeEmployeeDetails"));

export const Route = createFileRoute("/parties/fulltime/$id")({
  component: () => (
    <ProtectedRoute permission="employees"><FulltimeEmployeeDetails /></ProtectedRoute>
  ),
});
