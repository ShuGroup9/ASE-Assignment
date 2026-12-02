/**
 * @file tests/component/app/error-pages.test.tsx
 * @description 500 pages; each route group links to its own home and can retry; global-error has its own shell and theme.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import GlobalError from "@/app/global-error";
import PublicError from "@/app/(public)/error";
import AppError from "@/app/(app)/error";
import AdminError from "@/app/(internal)/admin/error";
import { THEME_ATTRIBUTE, THEME_STORAGE_KEY } from "@/components/layout/theme";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/") }));

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute(THEME_ATTRIBUTE);
});

describe("route group error pages", () => {
  it.each([
    ["(public)", PublicError, "/", "Back to home"],
    ["(app)", AppError, "/dashboard", "Back to dashboard"],
    ["(internal)/admin", AdminError, "/admin", "Back to admin home"],
  ])("%s links back to its home and retries", (_, ErrorPage, home, label) => {
    const retry = vi.fn();
    render(<ErrorPage retry={retry} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", home);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe("global error", () => {
  it("shows the shell in the saved theme", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    // It renders <html>, so it replaces the whole document.
    render(<GlobalError retry={vi.fn()} />, { container: document });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("link", { name: "EngageTrack 2.0" })).toHaveAttribute("href", "/");
    expect(document.documentElement).toHaveAttribute(THEME_ATTRIBUTE, "dark");
  });
});
