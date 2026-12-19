import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const MyAttendance = lazy(() => import("@/pages/MyAttendance"));

export const Route = createFileRoute("/my-attendance")({
  component: () => (
    <ProtectedRoute permission="myAttendance"><MyAttendance /></ProtectedRoute>
  ),
});
