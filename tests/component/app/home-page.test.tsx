/**
 * @file tests/component/app/home-page.test.tsx
 * @description Public home page.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import Home from "@/app/(public)/page";

describe("/ home page", () => {
  it("has a single h1 and a sign-in link", () => {
    render(<Home />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
  });
});
