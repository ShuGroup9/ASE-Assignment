/**
 * @file src/app/global-not-found.tsx
 * @description 404 for URLs that match no route.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import type { Metadata } from "next";
import { headers } from "next/headers";
import AppShell from "@/components/layout/app-shell";
import RootDocument from "@/components/layout/root-document";
import NotFoundView from "@/components/layout/not-found-view";

export const metadata: Metadata = { title: "Page not found | EngageTrack 2.0" };

interface GroupHome {
  productName: string;
  homeHref: string;
  homeLabel: string;
}

// Keep in step with the route groups' layouts.
const GROUPS: ReadonlyArray<GroupHome & { prefix: string }> = [
  { prefix: "/admin", productName: "EngageTrack 2.0 - Admin", homeHref: "/admin", homeLabel: "Back to admin home" },
  { prefix: "/dashboard", productName: "EngageTrack 2.0", homeHref: "/dashboard", homeLabel: "Back to dashboard" },
];
const PUBLIC: GroupHome = { productName: "EngageTrack 2.0", homeHref: "/", homeLabel: "Back to home" };

const groupFor = (path: string): GroupHome =>
  GROUPS.find(({ prefix }) => path === prefix || path.startsWith(`${prefix}/`)) ?? PUBLIC;

export default async function GlobalNotFound() {
  const path = (await headers()).get("x-pathname") ?? "/";
  const { productName, homeHref, homeLabel } = groupFor(path);

  return (
    <RootDocument>
      <AppShell productName={productName} homeHref={homeHref}>
        <NotFoundView homeHref={homeHref} homeLabel={homeLabel} />
      </AppShell>
    </RootDocument>
  );
}
