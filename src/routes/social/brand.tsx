import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SocialRoute } from "@/components/auth/lazyRouteWrappers";

const SocialBrandSettings = lazy(() => import("@/pages/social/BrandSettings"));

export const Route = createFileRoute("/social/brand")({
  component: () => (
    <SocialRoute><SocialBrandSettings /></SocialRoute>
  ),
});
