/**
 * @file tests/component/forbidden.test.tsx
 * @description 403 pages;
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Forbidden from "@/app/forbidden";
import PublicForbidden from "@/app/(public)/forbidden";
import AppForbidden from "@/app/(app)/forbidden";
import AdminForbidden from "@/app/(internal)/admin/forbidden";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/admin") }));
vi.mock("@/components/layout/root-document", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));

describe("forbidden pages", () => {
  it.each([
    ["root", Forbidden, "/", "Back to home"],
    ["(public)", PublicForbidden, "/", "Back to home"],
    ["(app)", AppForbidden, "/dashboard", "Back to dashboard"],
    ["(internal)/admin", AdminForbidden, "/admin", "Back to admin home"],
  ])("%s explains the user has no access and links home", (_, Page, home, label) => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/have access to this page/i);
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", home);
  });

  it("root page has the app shell", () => {
    render(<Forbidden />);
    expect(screen.getByRole("link", { name: "EngageTrack 2.0" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
});
