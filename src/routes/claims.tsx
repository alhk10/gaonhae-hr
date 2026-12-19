import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const Claims = lazy(() => import("@/pages/Claims"));

export const Route = createFileRoute("/claims")({
  component: () => (
    <ProtectedRoute permission="claims"><Claims /></ProtectedRoute>
  ),
});
