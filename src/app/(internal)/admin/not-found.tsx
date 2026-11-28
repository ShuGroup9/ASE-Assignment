/**
 * @file src/app/(internal)/admin/not-found.tsx
 * @description Rendered by notFound() inside the admin area.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import NotFoundView from "@/components/layout/not-found-view";

export default function NotFound() {
  return <NotFoundView homeHref="/admin" homeLabel="Back to admin home" />;
}
