/**
 * @file src/components/layout/not-found-view.tsx
 * @description 404 message with redirect to the homepage of the current route group.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import ErrorView, { type ErrorHomeProps } from "./error-view";

export function NotFoundView(props: ErrorHomeProps) {
  return (
    <ErrorView title="Page not found" message="The page you are looking for does not exist or has moved." {...props} />
  );
}

export default NotFoundView;
