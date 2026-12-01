/**
 * @file src/components/layout/not-found-view.tsx
 * @description 404 message with redirect to the homepage of the current route group.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import Link from "next/link";

export interface NotFoundViewProps {
  /** Home page of the route group the visitor is in. */
  homeHref: string;
  /** Button text */
  homeLabel: string;
}

export function NotFoundView({ homeHref, homeLabel }: NotFoundViewProps) {
  return (
    <>
      <h1 className="mb-3">Page not found</h1>
      <p className="mb-4">The page you are looking for does not exist or has moved.</p>
      <Link href={homeHref} className="btn-solid theme-primary">
        {homeLabel}
      </Link>
    </>
  );
}

export default NotFoundView;
