import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const SubmitClaim = lazy(() => import("@/pages/SubmitClaim"));

export const Route = createFileRoute("/submit-claim")({
  component: () => (
    <ProtectedRoute permission="submitClaim"><SubmitClaim /></ProtectedRoute>
  ),
});
