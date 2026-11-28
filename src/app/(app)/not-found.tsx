/**
 * @file src/app/(app)/not-found.tsx
 * @description Rendered by notFound() inside the signed-in app group.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import NotFoundView from "@/components/layout/not-found-view";

export default function NotFound() {
  return <NotFoundView homeHref="/dashboard" homeLabel="Back to dashboard" />;
}
