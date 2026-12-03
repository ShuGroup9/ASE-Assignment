/**
 * @file src/app/(internal)/admin/error.tsx
 * @description Rendered when a page inside the admin area throws.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
"use client";

import ServerErrorView from "@/components/layout/server-error-view";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <ServerErrorView homeHref="/admin" homeLabel="Back to admin home" retry={retry} />;
}
