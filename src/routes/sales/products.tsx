import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { SalesRoute } from "@/components/auth/lazyRouteWrappers";

const ProductManagement = lazy(() => import("@/pages/sales/ProductManagement"));

export const Route = createFileRoute("/sales/products")({
  component: () => (
    <SalesRoute><ProductManagement /></SalesRoute>
  ),
});
