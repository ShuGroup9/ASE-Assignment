/**
 * @file tests/component/layout/site-footer.test.tsx
 * @description SiteFooter; with the product and year.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import AppFooter from "@/components/layout/app-footer";

describe("<SiteFooter />", () => {
  it("is the page's footer with the product and year", () => {
    render(<AppFooter year={2026} />);
    expect(screen.getByRole("contentinfo")).toHaveTextContent("© 2026 EngageTrack 2.0");
  });
});
