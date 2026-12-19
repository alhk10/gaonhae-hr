import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const PublicPerthComp = lazy(() => import("@/pages/public/PublicPerthComp"));

export const Route = createFileRoute("/perthcomp")({
  component: PublicPerthComp,
});
