/**
 * Role rules shared by the sign-in flow and the route guard.
 *
 * The role always comes from Cognito group claims in a token that the backend
 * validates. Nothing here trusts a value typed by the browser.
 */

import type { Role } from "@/types";

export const roleLabels: Record<Role, string> = {
  admin: "Relief administrator",
  donor: "Donor",
  volunteer: "Volunteer",
  shelter: "Shelter coordinator",
};

export const roleHome: Record<Role, string> = {
  admin: "/admin",
  donor: "/donor",
  volunteer: "/volunteer",
  shelter: "/shelter",
};

/** Admin wins when a user is in more than one group. */
const ROLE_PRECEDENCE: Role[] = ["admin", "shelter", "volunteer", "donor"];

const GROUP_ROLES: Record<string, Role> = {
  admin: "admin",
  admins: "admin",
  administrator: "admin",
  "relief-admin": "admin",
  "relief_admin": "admin",
  donor: "donor",
  donors: "donor",
  volunteer: "volunteer",
  volunteers: "volunteer",
  shelter: "shelter",
  shelters: "shelter",
  "shelter-coordinator": "shelter",
  "shelter_coordinator": "shelter",
};

export function parseGroups(value: unknown): string[] {
  if (typeof value === "string") {
    return value
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
  }
  if (Array.isArray(value)) {
    return value
      .filter((part): part is string => typeof part === "string")
      .map((part) => part.trim())
      .filter(Boolean);
  }
  return [];
}

export function roleFromGroups(groups: readonly string[]): Role | null {
  const lowered = new Set(groups.map((group) => group.trim().toLowerCase()));
  for (const role of ROLE_PRECEDENCE) {
    for (const group of lowered) {
      if (GROUP_ROLES[group] === role) return role;
    }
  }
  return null;
}

export function roleFromClaims(claims: Record<string, unknown>): Role | null {
  return roleFromGroups(parseGroups(claims["cognito:groups"]));
}

export function homeForRole(role: Role): string {
  return roleHome[role];
}

/**
 * True when the role may open this path. The AI review page is open to every
 * signed-in role; each dashboard belongs to one role only.
 */
export function canAccessPath(role: Role, pathname: string): boolean {
  const path = pathname.split(/[?#]/)[0] || pathname;

  if (path === "/ai-allocation" || path.startsWith("/ai-allocation/")) {
    return true;
  }

  const sections: Array<{ prefix: string; role: Role }> = [
    { prefix: "/admin", role: "admin" },
    { prefix: "/donor", role: "donor" },
    { prefix: "/volunteer", role: "volunteer" },
    { prefix: "/shelter", role: "shelter" },
  ];

  for (const section of sections) {
    if (path === section.prefix || path.startsWith(`${section.prefix}/`)) {
      return role === section.role;
    }
  }

  return true;
}
