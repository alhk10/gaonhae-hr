import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SocialRoute } from "@/components/auth/lazyRouteWrappers";

const SocialCreatePost = lazy(() => import("@/pages/social/CreatePost"));

export const Route = createFileRoute("/social/create")({
  component: () => (
    <SocialRoute><SocialCreatePost /></SocialRoute>
  ),
});
