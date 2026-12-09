/**
 * @file src/app/(public)/reset-password/[token]/page.tsx
 * @description /reset-password/[token] page: reads the token from the URL and renders a reset-password form.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import ResetPasswordForm from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Reset password",
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({ params, searchParams }: PageProps<"/reset-password/[token]">) {
  const { token } = await params;
  const welcome = (await searchParams).welcome === "1";
  return <ResetPasswordForm token={token} mode={welcome ? "welcome" : "reset"} />;
}
