/**
 * @file tests/component/app/not-found-pages.test.tsx
 * @description 404 pages: the global not-found picks the route group from x-pathname; group not-found pages
 *              link to their own home.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { headers } from "next/headers";
import GlobalNotFound, { metadata } from "@/app/global-not-found";
import PublicNotFound from "@/app/(public)/not-found";
import AppNotFound from "@/app/(app)/not-found";
import AdminNotFound from "@/app/(internal)/admin/not-found";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/") }));
vi.mock("@/components/layout/root-document", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));

const requestHeaders = (init: Record<string, string>) =>
  vi.mocked(headers).mockResolvedValue(new Headers(init) as Awaited<ReturnType<typeof headers>>);

beforeEach(() => {
  requestHeaders({});
});

describe("global not-found", () => {
  it("is titled 'Page not found'", () => {
    expect(metadata.title).toBe("Page not found | EngageTrack 2.0");
  });

  it.each([
    ["/admin/missing/deep", "EngageTrack 2.0 - Admin", "/admin", "Back to admin home"],
    ["/dashboard/missing", "EngageTrack 2.0", "/dashboard", "Back to dashboard"],
    ["/missing", "EngageTrack 2.0", "/", "Back to home"],
    ["/administrator", "EngageTrack 2.0", "/", "Back to home"],
    ["/dashboards", "EngageTrack 2.0", "/", "Back to home"],
  ])("for %s shows the %s shell and links to %s", async (path, product, home, label) => {
    requestHeaders({ "x-pathname": path });

    render(await GlobalNotFound());

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Page not found");
    expect(screen.getByRole("link", { name: product })).toHaveAttribute("href", home);
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", home);
  });

  it("falls back to the public home when the path header is missing", async () => {
    render(await GlobalNotFound());
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
  });
});

describe("route group not-found pages", () => {
  it.each([
    ["(public)", PublicNotFound, "/", "Back to home"],
    ["(app)", AppNotFound, "/dashboard", "Back to dashboard"],
    ["(internal)/admin", AdminNotFound, "/admin", "Back to admin home"],
  ])("%s links back to its home", (_, NotFound, home, label) => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Page not found");
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", home);
  });
});
