import { lazy, useEffect, type ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  ClientOnly,
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { LoadingFallback } from "@/components/LoadingFallback";
import { reportLovableError } from "@/lib/lovable-error-reporting";

// The app (sign-in, providers and pages) loads in the browser only; the server sends the shell.
const ClientApp = lazy(() => import("@/components/ClientApp"));
const NotFound = lazy(() => import("@/pages/NotFound"));

const APP_ICON = "/lovable-uploads/fbbeccdc-3802-4172-9a2a-8e1b0f83829d.png";

// Only https://x.gaonhae.app may be indexed; every other host serving this app
// (gaonhae.app, *.lovable.app previews) is hidden from search.
const NOINDEX_SCRIPT = `if (window.location.hostname !== 'x.gaonhae.app') {
  var m = document.createElement('meta');
  m.name = 'robots';
  m.content = 'noindex, nofollow';
  document.head.appendChild(m);
}`;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      { title: "Gaonhae Taekwondo" },
      { name: "description", content: "Gaonhae Taekwondo management system" },
      { name: "author", content: "Gaonhae" },
      { property: "og:title", content: "Gaonhae Taekwondo" },
      { property: "og:url", content: "https://x.gaonhae.app/" },
      { property: "og:description", content: "Gaonhae Taekwondo management system" },
      { property: "og:type", content: "website" },
      { property: "og:image", content: APP_ICON },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@gaonhae" },
      { name: "twitter:image", content: APP_ICON },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "canonical", href: "https://x.gaonhae.app/" },
      { rel: "icon", href: APP_ICON, type: "image/png" },
    ],
    scripts: [{ children: NOINDEX_SCRIPT }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: () => <NotFound />,
  errorComponent: RootError,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <div id="root">{children}</div>
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <ClientOnly fallback={<LoadingFallback />}>
        <ClientApp>
          <Outlet />
        </ClientApp>
      </ClientOnly>
    </QueryClientProvider>
  );
}

function RootError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-2xl font-semibold text-foreground">This page didn't load</h1>
        <p className="text-sm text-muted-foreground">Something went wrong while loading this page.</p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            Try again
          </button>
          <a href="/" className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}
