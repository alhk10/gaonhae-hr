import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const TrialDetails = lazy(() => import("@/pages/parties/TrialDetails"));

export const Route = createFileRoute("/parties/trial/$id")({
  component: () => (
    <SalesRoute><TrialDetails /></SalesRoute>
  ),
});
