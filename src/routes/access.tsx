import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const PublicGradingList = lazy(() => import("@/pages/public/PublicGradingList"));

export const Route = createFileRoute("/access")({
  component: PublicGradingList,
});
