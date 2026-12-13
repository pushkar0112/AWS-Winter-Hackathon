import { describe, expect, it } from "vitest";

import {
  canAccessPath,
  homeForRole,
  parseGroups,
  roleFromClaims,
  roleFromGroups,
} from "@/lib/auth/roles";

describe("role claims", () => {
  it("maps a Cognito group to a role", () => {
    expect(roleFromGroups(["donor"])).toBe("donor");
    expect(roleFromGroups(["Volunteers"])).toBe("volunteer");
    expect(roleFromGroups(["shelter-coordinator"])).toBe("shelter");
    expect(roleFromGroups(["admin"])).toBe("admin");
  });

  it("gives admin precedence when a user is in several groups", () => {
    expect(roleFromGroups(["donor", "admin", "volunteer"])).toBe("admin");
    expect(roleFromGroups(["donor", "shelter"])).toBe("shelter");
  });

  it("returns null for unknown groups", () => {
    expect(roleFromGroups(["helpers", "strangers"])).toBeNull();
    expect(roleFromGroups([])).toBeNull();
  });

  it("reads a comma-separated group claim", () => {
    expect(parseGroups("admin, donor")).toEqual(["admin", "donor"]);
    expect(roleFromClaims({ "cognito:groups": "shelter,shelter-coordinator" })).toBe(
      "shelter",
    );
  });

  it("ignores a custom:role attribute with no group", () => {
    expect(roleFromClaims({ "custom:role": "admin" })).toBeNull();
    expect(roleFromClaims({ "cognito:groups": [], "custom:role": "admin" })).toBeNull();
  });
});

describe("role routing", () => {
  it("sends each role to its own dashboard", () => {
    expect(homeForRole("admin")).toBe("/admin");
    expect(homeForRole("donor")).toBe("/donor");
    expect(homeForRole("volunteer")).toBe("/volunteer");
    expect(homeForRole("shelter")).toBe("/shelter");
  });

  it("allows a role only inside its own section", () => {
    expect(canAccessPath("admin", "/admin/requests")).toBe(true);
    expect(canAccessPath("donor", "/donor")).toBe(true);
    expect(canAccessPath("volunteer", "/volunteer#claimed")).toBe(true);
    expect(canAccessPath("shelter", "/shelter/allocations")).toBe(true);
  });

  it("blocks a role from another role's dashboard", () => {
    expect(canAccessPath("donor", "/admin")).toBe(false);
    expect(canAccessPath("volunteer", "/admin/donations")).toBe(false);
    expect(canAccessPath("admin", "/donor")).toBe(false);
    expect(canAccessPath("shelter", "/volunteer")).toBe(false);
  });

  it("opens the AI review page to every signed-in role", () => {
    expect(canAccessPath("donor", "/ai-allocation")).toBe(true);
    expect(canAccessPath("volunteer", "/ai-allocation")).toBe(true);
    expect(canAccessPath("shelter", "/ai-allocation")).toBe(true);
    expect(canAccessPath("admin", "/ai-allocation")).toBe(true);
  });

  it("does not block public or unknown paths", () => {
    expect(canAccessPath("donor", "/")).toBe(true);
    expect(canAccessPath("donor", "/login")).toBe(true);
  });
});
