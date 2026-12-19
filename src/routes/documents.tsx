import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const DocumentLibrary = lazy(() => import("@/pages/DocumentLibrary"));

export const Route = createFileRoute("/documents")({
  component: () => (
    <ProtectedRoute><DocumentLibrary /></ProtectedRoute>
  ),
});
