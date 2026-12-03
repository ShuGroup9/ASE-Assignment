/**
 * @file src/app/(public)/sign-in/page.tsx
 * @description /sign-in page; renders the sign-in form; redirects to the user's home page if already signed in.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SignInForm, { type SignInNotice } from "@/components/auth/SignInForm";
import { homeFor } from "@/lib/auth/config";
import { peekSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: readonly SignInNotice[] = ["signed-out", "timed-out", "password-reset"];

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const session = await peekSession();
  if (session) redirect(homeFor(session.role));
  const { notice } = await searchParams;
  const value = typeof notice === "string" ? notice : undefined;
  const known = NOTICES.find((n) => n === value);
  return <SignInForm notice={known} />;
}
