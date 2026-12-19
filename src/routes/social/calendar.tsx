import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SocialRoute } from "@/components/auth/lazyRouteWrappers";

const SocialContentCalendar = lazy(() => import("@/pages/social/ContentCalendar"));

export const Route = createFileRoute("/social/calendar")({
  component: () => (
    <SocialRoute><SocialContentCalendar /></SocialRoute>
  ),
});
