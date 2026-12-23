/** Permission catalogue (engineering/API_CONTRACTS.md). "*" grants everything. */
export const PERMISSION_CATALOGUE = [
  "dashboard:read",
  "products:read",
  "products:write",
  "products:publish",
  "categories:write",
  "media:write",
  "inventory:read",
  "inventory:write",
  "orders:read",
  "orders:write",
  "orders:refund",
  "payments:read",
  "customers:read",
  "customers:write",
  "coupons:write",
  "campaigns:write",
  "reviews:moderate",
  "content:write",
  "settings:write",
  "communication:read",
  "communication:write",
  "roles:manage",
  "audit:read",
] as const;

export const WILDCARD = "*";

/** Whether a granted permission satisfies a required one. Supports "*" and "resource:*". */
export function permissionMatches(granted: string, required: string): boolean {
  if (granted === WILDCARD || granted === required) return true;
  if (granted.endsWith(":*")) return required.startsWith(granted.slice(0, -1));
  return false;
}

/** True when every required permission is satisfied by at least one granted permission. */
export function hasAllPermissions(granted: readonly string[], required: readonly string[]): boolean {
  return required.every((r) => granted.some((g) => permissionMatches(g, r)));
}

/** Valid keys a role may be given: catalogue entries, "*" and "resource:*" for a known resource. */
export function isAssignablePermission(key: string): boolean {
  if (key === WILDCARD) return true;
  if ((PERMISSION_CATALOGUE as readonly string[]).includes(key)) return true;
  if (key.endsWith(":*")) {
    const prefix = key.slice(0, -1);
    return PERMISSION_CATALOGUE.some((p) => p.startsWith(prefix));
  }
  return false;
}
