import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const PublicStudioRental = lazy(() => import("@/pages/public/PublicStudioRental"));

export const Route = createFileRoute("/rental")({
  component: PublicStudioRental,
});
