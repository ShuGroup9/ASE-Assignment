/**
 * @file tests/component/layout/app-footer.test.tsx
 * @description AppFooter; with the product, year, legal links and the GitHub repository.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import AppFooter, { GITHUB_REPO_URL } from "@/components/layout/app-footer";

describe("<AppFooter />", () => {
  it("is the page's footer with the product and year", () => {
    render(<AppFooter year={2026} />);
    expect(screen.getByRole("contentinfo")).toHaveTextContent("© 2026 EngageTrack 2.0");
  });

  it("links to the privacy policy and terms of use", () => {
    render(<AppFooter year={2026} />);
    expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Terms of use" })).toHaveAttribute("href", "/terms");
  });

  it("links to the GitHub repository in a new tab", () => {
    render(<AppFooter year={2026} />);
    const github = screen.getByRole("link", { name: /GitHub/ });
    expect(github).toHaveAttribute("href", GITHUB_REPO_URL);
    expect(github).toHaveAttribute("target", "_blank");
    expect(github).toHaveAttribute("rel", "noopener noreferrer");
  });
});
