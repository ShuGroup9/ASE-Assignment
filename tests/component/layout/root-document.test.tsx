/**
 * @file tests/component/layout/root-document.test.tsx
 * @description RootDocument; pre-hydration theme script carrying the request's CSP nonce, and children.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { headers } from "next/headers";
import RootDocument from "@/components/layout/root-document";
import { themeScript } from "@/components/layout/theme";

vi.mock("next/headers", () => ({ headers: vi.fn() }));

const requestHeaders = (init: Record<string, string>) =>
  vi.mocked(headers).mockResolvedValue(new Headers(init) as Awaited<ReturnType<typeof headers>>);

// Parsed into a separate Document, which jest-dom's matchers don't accept; assert on plain DOM values instead.
async function renderDocument() {
  const html = renderToStaticMarkup(await RootDocument({ children: <p id="child">Hello</p> }));
  return new DOMParser().parseFromString(`<!doctype html>${html}`, "text/html");
}

beforeEach(() => {
  requestHeaders({});
});

describe("<RootDocument />", () => {
  it("declares British English", async () => {
    const doc = await renderDocument();
    expect(doc.documentElement.getAttribute("lang")).toBe("en-GB");
  });

  it("puts the theme script in <head> with the request's CSP nonce", async () => {
    requestHeaders({ "x-nonce": "abc123" });
    const doc = await renderDocument();
    const script = doc.head.querySelector("script");
    expect(script?.getAttribute("nonce")).toBe("abc123");
    expect(script?.textContent).toBe(themeScript);
  });

  it("omits the nonce attribute when there is none", async () => {
    const doc = await renderDocument();
    const script = doc.head.querySelector("script");
    expect(script).not.toBeNull();
    expect(script?.hasAttribute("nonce")).toBe(false);
  });

  it("renders the children in <body>", async () => {
    const doc = await renderDocument();
    expect(doc.body.querySelector("#child")?.textContent).toBe("Hello");
  });
});
