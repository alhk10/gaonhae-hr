import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const Settings = lazy(() => import("@/pages/Settings"));

export const Route = createFileRoute("/settings")({
  component: () => (
    <ProtectedRoute><Settings /></ProtectedRoute>
  ),
});
