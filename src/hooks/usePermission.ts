import { useAuth, AuthUser } from "@/context/AuthContext";

export function checkPermission(user: AuthUser | null, permission: string | string[]): boolean {
  if (!user) {
    return false;
  }

  // Super-Admin Bypass
  if (user.role?.includes("Super-Admin")) {
    return true;
  }

  // Ensure permission is an array for consistent checking
  const permissionsToCheck = Array.isArray(permission) ? permission : [permission];

  // If no permissions are requested, technically it's a pass
  if (permissionsToCheck.length === 0) {
    return true;
  }

  return permissionsToCheck.some((p) => user.all_permissions?.includes(p));
}

export function usePermission(permission: string | string[]): boolean {
  const { user } = useAuth();
  return checkPermission(user, permission);
}
