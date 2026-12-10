/**
 * @file src/app/(app)/layout.tsx
 * @description Signed-in shell for every protected page: app header with username and sign-out,
 *              plus the session timeout dialog.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import React from "react";
import AppShell, { type AppNavLink } from "@/components/layout/app-shell";
import RootDocument from "@/components/layout/root-document";
import AppFooter from "@/components/layout/app-footer";
import SessionTimeoutDialog from "@/components/auth/SessionTimeoutDialog";
import SignOutButton from "@/components/auth/SignOutButton";
import type { UserRole } from "@/db/auth/schema";
import { requirePageSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "EngageTrack 2.0",
    template: "%s | EngageTrack 2.0" },
  description: "Service for education sector; tracking individual contributions to a group software projects.",
};

const navigationByRole: Record<UserRole, AppNavLink[]> = {
  student: [
    { href: "/dashboard", label: "My teams" },
    { href: "/activity", label: "My activity" },
    { href: "/connections", label: "Connected tools" },
  ],
  supervisor: [
    { href: "/supervisor/activity", label: "Activity" },
    { href: "/supervisor/students", label: "Student evidence" },
  ],
  admin: [],
};

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { csrfToken, role } = await requirePageSession();
  return (
    <RootDocument>
      <AppShell
        productName="EngageTrack 2.0"
        homeHref="/dashboard"
        navigation={navigationByRole[role]}
        actions={<SignOutButton csrfToken={csrfToken} />}
        footer={<AppFooter />}
      >
        {children}
      </AppShell>
      <SessionTimeoutDialog csrfToken={csrfToken} />
    </RootDocument>
  );
}
