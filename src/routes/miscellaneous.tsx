import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthGuard, PositionAccessGuard } from "@/components/auth/lazyRouteWrappers";

const Miscellaneous = lazy(() => import("@/pages/Miscellaneous"));

export const Route = createFileRoute("/miscellaneous")({
  component: () => (
    <AuthGuard><PositionAccessGuard allowedPositions={['Partner', 'Senior Partner']}><Miscellaneous /></PositionAccessGuard></AuthGuard>
  ),
});
