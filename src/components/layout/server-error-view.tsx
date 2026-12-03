/**
 * @file src/components/layout/server-error-view.tsx
 * @description 500 message with a retry button and a link home.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
"use client";

import ErrorView, { type ErrorHomeProps } from "./error-view";

export interface ServerErrorViewProps extends ErrorHomeProps {
  /** Re-fetches and re-renders the page; passed to error.tsx by Next. */
  retry: () => void;
}

export function ServerErrorView({ retry, ...home }: ServerErrorViewProps) {
  return (
    <ErrorView
      title="Something went wrong"
      message="The page could not be loaded. Try again, or come back later if the problem continues."
      actions={
        <button type="button" className="btn-solid theme-primary" onClick={() => retry()}>
          Try again
        </button>
      }
      {...home}
    />
  );
}

export default ServerErrorView;
