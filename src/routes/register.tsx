import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const StudentRegistration = lazy(() => import("@/pages/StudentRegistration"));

export const Route = createFileRoute("/register")({
  component: StudentRegistration,
});
