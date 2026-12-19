import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SocialRoute } from "@/components/auth/lazyRouteWrappers";

const SocialDashboard = lazy(() => import("@/pages/social/SocialDashboard"));

export const Route = createFileRoute("/social/dashboard")({
  component: () => (
    <SocialRoute><SocialDashboard /></SocialRoute>
  ),
});
