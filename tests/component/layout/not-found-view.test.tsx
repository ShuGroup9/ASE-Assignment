/**
 * @file tests/component/layout/not-found-view.test.tsx
 * @description NotFoundView; page heading, explanation and the link back to the route group's home.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import NotFoundView from "@/components/layout/not-found-view";

describe("<NotFoundView />", () => {
  it("explains the page was not found, as the page heading", () => {
    render(<NotFoundView homeHref="/" homeLabel="Back to home" />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Page not found");
    expect(screen.getByText(/does not exist or has moved/i)).toBeInTheDocument();
  });

  it("links back to the given home page with the given label", () => {
    render(<NotFoundView homeHref="/admin" homeLabel="Back to admin home" />);

    expect(screen.getByRole("link", { name: "Back to admin home" })).toHaveAttribute("href", "/admin");
  });
});
