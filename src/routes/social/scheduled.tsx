import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SocialRoute } from "@/components/auth/lazyRouteWrappers";

const SocialScheduledPosts = lazy(() => import("@/pages/social/ScheduledPosts"));

export const Route = createFileRoute("/social/scheduled")({
  component: () => (
    <SocialRoute><SocialScheduledPosts /></SocialRoute>
  ),
});
