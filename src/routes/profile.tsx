import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const Profile = lazy(() => import("@/pages/Profile"));

export const Route = createFileRoute("/profile")({
  component: () => (
    <ProtectedRoute permission="profile"><Profile /></ProtectedRoute>
  ),
});
