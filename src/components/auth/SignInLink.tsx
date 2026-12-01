/**
 * @file src/components/auth/SignInLink.tsx
 * @description "Sign in" button for the signed-out header; hidden on the auth pages themselves.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const HIDDEN_ON = ["/sign-in", "/reset-password"];

export function SignInLink() {
  const pathname = usePathname();
  if (HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  return (
    <Link className="btn-outline theme-primary btn-sm" href="/sign-in">
      Sign in
    </Link>
  );
}

export default SignInLink;
