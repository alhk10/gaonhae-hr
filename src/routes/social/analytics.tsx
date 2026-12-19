import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SocialRoute } from "@/components/auth/lazyRouteWrappers";

const SocialAnalytics = lazy(() => import("@/pages/social/Analytics"));

export const Route = createFileRoute("/social/analytics")({
  component: () => (
    <SocialRoute><SocialAnalytics /></SocialRoute>
  ),
});
