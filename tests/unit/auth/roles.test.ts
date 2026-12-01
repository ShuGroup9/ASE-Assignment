/**
 * @file tests/unit/auth/roles.test.ts
 * @description Role labels, role list order and the isUserRole guard.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { describe, expect, it } from "vitest";
import { isUserRole, ROLE_LABELS, ROLES } from "@/components/auth/roles";
import { userRole } from "@/db/auth/schema";

describe("ROLE_LABELS / ROLES", () => {
  it("has a display label for every role", () => {
    expect(ROLE_LABELS).toEqual({ student: "Student", supervisor: "Supervisor", admin: "Admin" });
  });

  it("lists every database role, in display order", () => {
    expect(ROLES).toEqual(["student", "supervisor", "admin"]);
    expect([...ROLES].sort()).toEqual([...userRole.enumValues].sort());
  });
});

describe("isUserRole", () => {
  it.each(["student", "supervisor", "admin"])("accepts %s", (value) => {
    expect(isUserRole(value)).toBe(true);
  });

  it.each([["empty string", ""], ["label, not value", "Admin"], ["unknown", "root"], ["padded", " admin"]])(
    "rejects %s",
    (_, value) => {
      expect(isUserRole(value)).toBe(false);
    },
  );

  it.each([null, undefined, 1, {}, ["admin"]])("rejects non-string %o", (value) => {
    expect(isUserRole(value)).toBe(false);
  });

  it("does not treat Object.prototype keys as roles", () => {
    expect(isUserRole("toString")).toBe(false);
    expect(isUserRole("constructor")).toBe(false);
  });
});
