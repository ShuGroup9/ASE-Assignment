/**
 * @file src/components/auth/roles.ts
 * @description Display labels for user roles, shared by server and client components.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { UserRole } from "@/db/auth/schema";

export const ROLE_LABELS: Record<UserRole, string> = {
  student: "Student",
  supervisor: "Supervisor",
  admin: "Admin",
};

export const ROLES = Object.keys(ROLE_LABELS) as UserRole[];

export const isUserRole = (value: unknown): value is UserRole =>
  typeof value === "string" && (ROLES as string[]).includes(value);
