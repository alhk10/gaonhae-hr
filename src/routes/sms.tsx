import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const SmsBridge = lazy(() => import("@/pages/SmsBridge"));

export const Route = createFileRoute("/sms")({
  component: () => (
    <ProtectedRoute><SmsBridge /></ProtectedRoute>
  ),
});
