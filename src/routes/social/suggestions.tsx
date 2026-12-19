import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SocialRoute } from "@/components/auth/lazyRouteWrappers";

const SocialSuggestions = lazy(() => import("@/pages/social/Suggestions"));

export const Route = createFileRoute("/social/suggestions")({
  component: () => (
    <SocialRoute><SocialSuggestions /></SocialRoute>
  ),
});
