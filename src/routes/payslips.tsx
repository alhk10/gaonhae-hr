import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { ProtectedRoute } from "@/components/auth/lazyRouteWrappers";

const Payslips = lazy(() => import("@/pages/Payslips"));

export const Route = createFileRoute("/payslips")({
  validateSearch:(s:Record<string,unknown>):{year?:number;month?:string;tab?:string}=>({...((Number(s['year'])>=2000&&Number(s['year'])<=2099)?{year:Number(s['year'])}:{}),...(typeof s['month']==='string'?{month:s['month']}:{}),...(typeof s['tab']==='string'?{tab:s['tab']}: {})}),
  head:()=>({meta:[{title:'Payslips | Gaonhae'},{name:'description',content:'View and download saved employee payslips.'},{property:'og:title',content:'Gaonhae payslips'},{property:'og:description',content:'Protected employee salary records.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary'}]}),
  component: () => (
    <ProtectedRoute permission="payslips"><Payslips /></ProtectedRoute>
  ),
});
