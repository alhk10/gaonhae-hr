import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const CctvMonitoring = lazy(() => import("@/pages/CctvMonitoring"));

export const Route = createFileRoute("/cctv")({
  component: () => (
    <ProtectedRoute permission="cctvMonitoring"><CctvMonitoring /></ProtectedRoute>
  ),
});
