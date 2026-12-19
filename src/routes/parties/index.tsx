import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const PartyManagement = lazy(() => import("@/pages/PartyManagement"));

export const Route = createFileRoute("/parties/")({
  component: () => (
    <ProtectedRoute><PartyManagement /></ProtectedRoute>
  ),
});
