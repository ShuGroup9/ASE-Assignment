/**
 * @file src/app/forbidden.tsx
 * @description 403 when a route group's layout calls forbidden()
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import AppShell from "@/components/layout/app-shell";
import ForbiddenView from "@/components/layout/forbidden-view";
import RootDocument from "@/components/layout/root-document";

export default function Forbidden() {
  return (
    <RootDocument>
      <title>Access denied | EngageTrack 2.0</title>
      <AppShell productName="EngageTrack 2.0">
        <ForbiddenView homeHref="/" homeLabel="Back to home" />
      </AppShell>
    </RootDocument>
  );
}
