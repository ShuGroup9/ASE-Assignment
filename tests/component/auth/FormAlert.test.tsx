/**
 * @file tests/component/auth/FormAlert.test.tsx
 * @description FormAlert; role per tone, title heading and detail, focusability, close button and ref.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import FormAlert from "@/components/auth/FormAlert";

describe("<FormAlert />", () => {
  it("is an assertive alert for the danger tone", () => {
    render(<FormAlert tone="danger" title="Something failed">Try again.</FormAlert>);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveClass("alert", "theme-danger");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it.each(["success", "info"] as const)("is a polite status for the %s tone", (tone) => {
    render(<FormAlert tone={tone} title="Heads up">Detail</FormAlert>);

    expect(screen.getByRole("status")).toHaveClass("alert", `theme-${tone}`);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the title as a heading and the children as detail", () => {
    render(<FormAlert tone="info" title="You have signed out.">Sign in again to continue.</FormAlert>);

    expect(screen.getByRole("heading", { level: 5, name: "You have signed out." })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Sign in again to continue.");
  });

  it("renders without children", () => {
    render(<FormAlert tone="success" title="Saved" />);

    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("can receive focus programmatically but is not in the tab order", () => {
    render(<FormAlert tone="danger" title="Failed" />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("tabindex", "-1");
    alert.focus();
    expect(alert).toHaveFocus();
  });

  it("forwards its ref to the alert element", () => {
    const ref = createRef<HTMLDivElement>();
    render(<FormAlert ref={ref} tone="danger" title="Failed" />);

    expect(ref.current).toBe(screen.getByRole("alert"));
  });

  it("has a labelled Bootstrap close button", () => {
    render(<FormAlert tone="danger" title="Failed" />);

    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toHaveAttribute("type", "button");
    expect(close).toHaveAttribute("data-bs-dismiss", "alert");
  });
});
