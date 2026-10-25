import { Link, Outlet } from "react-router-dom";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, isPlatformStaff } from "@/context/AuthContext";
import { toast } from "sonner";
import { useEffect } from "react";
import { ShieldAlert } from "lucide-react";

interface PermissionRouteProps {
  requires: string | string[];
  // Platform-only pages (e.g. /admin/*) must stay unreachable for any user with a
  // home tenant even if their role somehow holds the matching permission - permissions
  // aren't tenant-scoped, so this is a hard check on top of the usual one.
  platformOnly?: boolean;
}

export default function PermissionRoute({ requires, platformOnly = false }: PermissionRouteProps) {
  const { user } = useAuth();
  const hasPermission = usePermission(requires) && (!platformOnly || isPlatformStaff(user));

  useEffect(() => {
    if (!hasPermission) {
      toast.error("You do not have permission to access this page.");
    }
  }, [hasPermission]);

  if (hasPermission) {
    return <Outlet />;
  }

  // Render in place rather than redirecting - the usual redirect target ("/") can
  // itself be permission-gated (e.g. Dashboard), which would otherwise loop forever.
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-center text-muted-foreground">
      <ShieldAlert className="h-10 w-10" />
      <p className="text-lg font-medium text-foreground">You don't have access to this page</p>
      <p className="text-sm">Contact your administrator if you believe this is a mistake.</p>
      <Link to="/profile" className="text-sm text-primary underline hover:text-primary/90">
        Go to your profile
      </Link>
    </div>
  );
}
