/**
 * @file src/components/layout/forbidden-view.tsx
 * @description 403 message with a link home.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import ErrorView, { type ErrorHomeProps } from "./error-view";

export function ForbiddenView(props: ErrorHomeProps) {
  return (
    <ErrorView
      title="You do not have access to this page"
      message="If you believe this is incorrect, contact your supervisor or an administrator."
      {...props}
    />
  );
}

export default ForbiddenView;
