/**
 * @file src/app/global-error.tsx
 * @description 500 when a route group's layout throws; replaces the whole document.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
"use client";

import "@/app/globals.css";
import "bootstrap/dist/css/bootstrap.min.css";
import AppShell from "@/components/layout/app-shell";
import ServerErrorView from "@/components/layout/server-error-view";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <body>
        <title>Something went wrong | EngageTrack 2.0</title>
        <AppShell productName="EngageTrack 2.0">
          <ServerErrorView homeHref="/" homeLabel="Back to home" retry={retry} />
        </AppShell>
      </body>
    </html>
  );
}
