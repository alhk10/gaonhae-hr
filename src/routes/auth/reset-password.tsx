import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const ResetPassword = lazy(() => import("@/pages/auth/ResetPassword"));

export const Route = createFileRoute("/auth/reset-password")({
  component: ResetPassword,
});
