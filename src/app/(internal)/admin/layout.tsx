/**
 * @file src/app/(internal)/admin/layout.tsx
 * @description Admin area layout; "EngageTrack 2.0 - Admin" title and Users / Teams / Audit log navigation.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import React from "react";
import AppShell from "@/components/layout/app-shell";
import RootDocument from "@/components/layout/root-document";
import AppFooter from "@/components/layout/app-footer";
import SessionTimeoutDialog from "@/components/auth/SessionTimeoutDialog";
import SignOutButton from "@/components/auth/SignOutButton";
import { IDLE_TIMEOUT_MS } from "@/lib/auth/config";
import { requirePageSession } from "@/lib/auth/session";

const NAVIGATION = [
  { href: "/admin/users", label: "Users" },
  { href: "/admin/teams", label: "Teams" },
  { href: "/admin/audit", label: "Audit log" },
];

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "EngageTrack 2.0 - Admin",
    template: "%s | EngageTrack 2.0 - Admin" },
  description: "Service for education sector; tracking individual contributions to a group software projects.",
};

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { csrfToken } = await requirePageSession();
  return (
    <RootDocument>
      <AppShell
        productName="EngageTrack 2.0 - Admin"
        homeHref="/admin"
        navigation={NAVIGATION}
        actions={<SignOutButton csrfToken={csrfToken} />}
        footer={<AppFooter />}
      >
        {children}
      </AppShell>
      <SessionTimeoutDialog csrfToken={csrfToken} idleTimeoutMinutes={IDLE_TIMEOUT_MS.admin / 60000} warningSeconds={30} />
    </RootDocument>
  );
}
