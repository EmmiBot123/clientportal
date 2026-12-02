import type { UserRole } from "@/types/pcb";

/**
 * Returns the default dashboard path for a given user role.
 */
export function getDashboardRoute(role?: UserRole | string | null): string {
  if (role === "admin") return "/admin";
  if (role === "staff") return "/staff";
  return "/client";
}

/**
 * Returns a human-readable dashboard label for a given user role.
 */
export function getDashboardLabel(role?: UserRole | string | null): string {
  if (role === "admin") return "Open Admin Console";
  if (role === "staff") return "Open Staff Workspace";
  return "Open Client Portal";
}
