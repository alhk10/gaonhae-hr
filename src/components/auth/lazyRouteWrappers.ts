import { lazy } from 'react';

// Route files load their access guards in the browser only: the guards read the signed-in
// session, which does not exist while the server prepares the page shell.
export const ProtectedRoute = lazy(() => import('./RouteWrappers').then((m) => ({ default: m.ProtectedRoute })));
export const SalesRoute = lazy(() => import('./RouteWrappers').then((m) => ({ default: m.SalesRoute })));
export const PayrollRoute = lazy(() => import('./RouteWrappers').then((m) => ({ default: m.PayrollRoute })));
export const AuthGuard = lazy(() => import('./AuthGuard'));
export const PositionAccessGuard = lazy(() => import('./PositionAccessGuard'));
export const SocialRoute = lazy(() => import('./SocialRoute'));
