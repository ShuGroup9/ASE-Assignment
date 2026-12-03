/**
 * @file src/app/robots.ts
 * @description GET /robots.txt; disallow every crawler and agent.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */

import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
