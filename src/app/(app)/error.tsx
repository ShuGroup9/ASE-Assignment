/**
 * @file src/app/(app)/error.tsx
 * @description Rendered when a page inside the signed-in app group throws.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
"use client";

import ServerErrorView from "@/components/layout/server-error-view";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <ServerErrorView homeHref="/dashboard" homeLabel="Back to dashboard" retry={retry} />;
}
