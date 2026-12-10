/**
 * @file src/app/(internal)/admin/forbidden.tsx
 * @description Rendered by forbidden() inside the admin area.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import ForbiddenView from "@/components/layout/forbidden-view";

export default function Forbidden() {
  return <ForbiddenView homeHref="/admin" homeLabel="Back to admin home" />;
}
