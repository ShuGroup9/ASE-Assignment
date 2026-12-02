/**
 * @file src/app/(public)/forbidden.tsx
 * @description Rendered by forbidden() inside the public group.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import ForbiddenView from "@/components/layout/forbidden-view";

export default function Forbidden() {
  return <ForbiddenView homeHref="/" homeLabel="Back to home" />;
}
