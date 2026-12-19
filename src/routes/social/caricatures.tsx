import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SocialRoute } from "@/components/auth/lazyRouteWrappers";

const SocialCaricatureLibrary = lazy(() => import("@/pages/social/CaricatureLibrary"));

export const Route = createFileRoute("/social/caricatures")({
  component: () => (
    <SocialRoute><SocialCaricatureLibrary /></SocialRoute>
  ),
});
