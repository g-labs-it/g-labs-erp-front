import { ReactNode } from "react";
import { usePermission } from "@/hooks/usePermission";

interface PermissionGuardProps {
  requires: string | string[];
  fallback?: ReactNode;
  children: ReactNode;
}

export default function PermissionGuard({
  requires,
  fallback = null,
  children,
}: PermissionGuardProps) {
  const hasPermission = usePermission(requires);

  if (!hasPermission) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
