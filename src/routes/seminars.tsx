import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const PublicSeminarPayment = lazy(() => import("@/pages/public/PublicSeminarPayment"));

export const Route = createFileRoute("/seminars")({
  component: PublicSeminarPayment,
});
