import { Navigate, Outlet } from "react-router-dom";
import { usePermission } from "@/hooks/usePermission";
import { toast } from "sonner";
import { useEffect } from "react";

interface PermissionRouteProps {
  requires: string | string[];
}

export default function PermissionRoute({ requires }: PermissionRouteProps) {
  const hasPermission = usePermission(requires);

  useEffect(() => {
    if (!hasPermission) {
      toast.error("You do not have permission to access this page.");
    }
  }, [hasPermission]);

  return hasPermission ? <Outlet /> : <Navigate to="/" replace />;
}
