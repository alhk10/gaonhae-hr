import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const Attendance = lazy(() => import("@/pages/Attendance"));

export const Route = createFileRoute("/attendance")({
  component: () => (
    <ProtectedRoute permission="attendance"><Attendance /></ProtectedRoute>
  ),
});
