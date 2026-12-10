/**
 * @file src/components/layout/bootstrap-client.tsx
 * @description Loads Bootstrap's JS bundle in the browser only.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

"use client";

import { useEffect } from "react";

export default function BootstrapClient() {
  useEffect(() => {
    void import("bootstrap/dist/js/bootstrap.bundle.min.js");
  }, []);

  return null;
}
