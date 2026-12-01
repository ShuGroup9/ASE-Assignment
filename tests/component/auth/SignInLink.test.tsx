/**
 * @file tests/component/auth/SignInLink.test.tsx
 * @description SignInLink; links to /sign-in, hidden on the sign-in and reset-password pages.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import SignInLink from "@/components/auth/SignInLink";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/") }));

beforeEach(() => {
  vi.mocked(usePathname).mockReturnValue("/");
});

describe("<SignInLink />", () => {
  it.each(["/", "/about", "/sign-in-help", "/reset-passwords"])("shows a Sign in link on %s", (path) => {
    vi.mocked(usePathname).mockReturnValue(path);
    render(<SignInLink />);

    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
  });

  it.each(["/sign-in", "/sign-in/", "/reset-password", "/reset-password/abc123"])("renders nothing on %s", (path) => {
    vi.mocked(usePathname).mockReturnValue(path);
    const { container } = render(<SignInLink />);
    expect(container).toBeEmptyDOMElement();
  });
});
