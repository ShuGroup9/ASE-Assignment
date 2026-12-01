/**
 * @file tests/component/layout/bootstrap-client.test.tsx
 * @description BootstrapClient; renders nothing and loads Bootstrap's JS bundle once mounted in the browser.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Shared
 */
import { describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import BootstrapClient from "@/components/layout/bootstrap-client";

const loaded = vi.hoisted(() => vi.fn());
vi.mock("bootstrap/dist/js/bootstrap.bundle.min.js", () => {
  loaded();
  return {};
});

describe("<BootstrapClient />", () => {
  it("renders nothing and loads the Bootstrap bundle after mount", async () => {
    expect(loaded).not.toHaveBeenCalled();

    const { container } = render(<BootstrapClient />);

    expect(container).toBeEmptyDOMElement();
    await waitFor(() => expect(loaded).toHaveBeenCalledTimes(1));
  });
});
