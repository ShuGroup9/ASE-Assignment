/**
 * @file src/app/(public)/error.tsx
 * @description Rendered when a page inside the public group throws.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
"use client";

import ServerErrorView from "@/components/layout/server-error-view";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <ServerErrorView homeHref="/" homeLabel="Back to home" retry={retry} />;
}
