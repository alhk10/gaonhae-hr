import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const Index = lazy(() => import("@/pages/Index"));
const PublicGradingList = lazy(() => import("@/pages/public/PublicGradingList"));

// Hostname-aware root: gradinglist.* → /access
const HostnameRouter = () => {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (host.startsWith('gradinglist.')) return <PublicGradingList />;
  return <Index />;
};

export const Route = createFileRoute("/")({
  component: HostnameRouter,
});
