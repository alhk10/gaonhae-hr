import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const PublicHelloChat = lazy(() => import("@/pages/public/PublicHelloChat"));

export const Route = createFileRoute("/hello")({
  component: PublicHelloChat,
});
