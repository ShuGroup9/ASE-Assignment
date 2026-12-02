/**
 * @file src/components/layout/error-view.tsx
 * @description Shared look of every error page (403, 404, 500)
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import type { ReactNode } from "react";
import Link from "next/link";

export interface ErrorHomeProps {
  /** Home page of the route group the visitor is in. */
  homeHref: string;
  /** Button text */
  homeLabel: string;
}

export interface ErrorViewProps extends ErrorHomeProps {
  title: string;
  message: string;
  /** Extra buttons, shown before the home link. */
  actions?: ReactNode;
}

export function ErrorView({ title, message, homeHref, homeLabel, actions }: ErrorViewProps) {
  return (
    <>
      <h1 className="mb-3">{title}</h1>
      <p className="mb-4">{message}</p>
      <div className="d-flex flex-wrap gap-2">
        {actions}
        <Link href={homeHref} className={`${actions ? "btn-outline" : "btn-solid"} theme-primary`}>
          {homeLabel}
        </Link>
      </div>
    </>
  );
}

export default ErrorView;
