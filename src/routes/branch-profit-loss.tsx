import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthGuard, PositionAccessGuard } from "@/components/auth/lazyRouteWrappers";

const BranchProfitLoss = lazy(() => import("@/pages/BranchProfitLoss"));

export const Route = createFileRoute("/branch-profit-loss")({
  component: () => (
    <AuthGuard><PositionAccessGuard allowedPositions={['Partner', 'Senior Partner']}><BranchProfitLoss /></PositionAccessGuard></AuthGuard>
  ),
});
