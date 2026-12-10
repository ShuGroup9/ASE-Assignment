/**
 * @file src/app/(public)/not-found.tsx
 * @description Rendered by notFound() inside the public group.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import NotFoundView from "@/components/layout/not-found-view";

export default function NotFound() {
  return <NotFoundView homeHref="/" homeLabel="Back to home" />;
}
