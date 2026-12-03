/**
 * @file src/app/(app)/forbidden.tsx
 * @description Rendered by forbidden() inside the signed-in app group.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import ForbiddenView from "@/components/layout/forbidden-view";

export default function Forbidden() {
  return <ForbiddenView homeHref="/dashboard" homeLabel="Back to dashboard" />;
}
