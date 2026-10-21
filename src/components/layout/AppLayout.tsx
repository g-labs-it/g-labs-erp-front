import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Outlet, Link, useNavigate } from "react-router-dom";
import { Bell, User, Power, Download, Building2, Loader2 } from "lucide-react";
import { AppSidebar } from "./AppSidebar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { useAuth, isPlatformStaff as checkIsPlatformStaff } from "@/context/AuthContext";
import api from "@/lib/api";
import { toast } from "sonner";

const getImageUrl = (path: string) => {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  const baseUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8032/api/v1";
  const origin = baseUrl.replace(/\/api(\/v1)?$/, "");
  return `${origin}/storage/${path}`;
};

export default function AppLayout() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const deferredPrompt = useRef<any>(null);

  // Platform staff (Super-Admin/Admin) have no tenant_id of their own - they must
  // switch to a tenant here before any tenant-scoped page works.
  const isPlatformStaff = checkIsPlatformStaff(user);
  const [tenants, setTenants] = useState<any[]>([]);
  const [isSwitching, setIsSwitching] = useState(false);

  const initials = user?.name ? user.name.split(' ').map(n => n[0]).join('').toUpperCase() : "??";
  const profileImageUrl = (user as any)?.profile_picture ? getImageUrl((user as any).profile_picture) : "";

  useEffect(() => {
    if (!isPlatformStaff) return;
    api.get("/tenants", { params: { per_page: 1000 } })
      .then(res => {
        const data = res.data?.data;
        setTenants(Array.isArray(data?.data) ? data.data : data || []);
      })
      .catch(err => console.error("Failed to fetch tenants", err));
  }, [isPlatformStaff]);

  async function handleSwitchTenant(tenantId: string) {
    try {
      setIsSwitching(true);
      const res = await api.put("/auth/switch-tenant", { tenant_id: tenantId ? Number(tenantId) : null });
      updateUser(res.data.data);
      queryClient.invalidateQueries();
      toast.success(tenantId ? "Switched active tenant" : "Cleared active tenant");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to switch tenant");
    } finally {
      setIsSwitching(false);
    }
  }

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      deferredPrompt.current = e;
      setCanInstall(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener("appinstalled", () => {
      setCanInstall(false);
      deferredPrompt.current = null;
    });
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  async function handleInstall() {
    if (!deferredPrompt.current) return;
    deferredPrompt.current.prompt();
    const { outcome } = await deferredPrompt.current.userChoice;
    if (outcome === "accepted") {
      setCanInstall(false);
      deferredPrompt.current = null;
    }
  }

  async function handleLogout() {
    try {
      setIsLoggingOut(true);
      await logout();
      setIsLogoutOpen(false);
      toast.success("Signed out successfully");
      navigate("/login", { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full bg-background">
      <AppSidebar />
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-md">
          <div className="ml-auto flex items-center gap-2">
            {isPlatformStaff && (
              <div className="hidden sm:flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                <select
                  value={(user as any)?.active_tenant_id || ""}
                  onChange={(e) => handleSwitchTenant(e.target.value)}
                  disabled={isSwitching}
                  className="h-9 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-[160px]"
                >
                  <option value="">Select tenant...</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            )}
            {canInstall && (
              <Button
                variant="outline"
                size="sm"
                className="hidden sm:flex items-center gap-1.5 text-xs font-medium"
                onClick={handleInstall}
                title="Install App"
              >
                <Download className="h-3.5 w-3.5" />
                Install App
              </Button>
            )}
            {canInstall && (
              <Button
                variant="ghost"
                size="icon"
                className="sm:hidden"
                onClick={handleInstall}
                title="Install App"
              >
                <Download className="h-4 w-4" />
              </Button>
            )}
            <Button variant="ghost" size="icon" className="relative">
              <Bell className="h-4 w-4" />
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-primary" />
            </Button>

            <div className="flex items-center ml-2 border-l pl-4 border-border">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-3 outline-none hover:opacity-80 transition-opacity">
                    <span className="text-sm font-medium hidden sm:inline-block text-foreground">{user?.name}</span>
                    <div className="relative">
                      <Avatar className="h-9 w-9 border border-border ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                        <AvatarImage src={profileImageUrl} className="object-cover" />
                        <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">{initials}</AvatarFallback>
                      </Avatar>
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-green-500 border-2 border-background" />
                    </div>
                  </button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-56 mt-1 shadow-lg">
                  <div className="flex items-center gap-3 p-3">
                    <div className="relative">
                      <Avatar className="h-10 w-10 border border-border">
                        <AvatarImage src={profileImageUrl} className="object-cover" />
                        <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">{initials}</AvatarFallback>
                      </Avatar>
                      <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-green-500 border-2 border-background" />
                    </div>
                    <div className="flex flex-col space-y-0.5">
                      <p className="text-sm font-semibold leading-none text-foreground">{user?.name}</p>
                      <p className="text-xs text-muted-foreground capitalize">{(user as any)?.role || "Admin"}</p>
                    </div>
                  </div>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem asChild className="cursor-pointer py-2">
                    <Link to="/profile" className="flex items-center">
                      <User className="mr-2 h-4 w-4 text-muted-foreground" />
                      <span>My Profile</span>
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    className="cursor-pointer py-2 text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-900/10"
                    onSelect={() => setIsLogoutOpen(true)}
                  >
                    <Power className="mr-2 h-4 w-4" />
                    <span>Log Out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>

        <footer className="py-4 px-4 md:px-6 lg:px-8 border-t border-border/40 text-center sm:text-left">
          <p className="text-xs text-muted-foreground break-words">
            &copy; {new Date().getFullYear()} made with ❤️ by{" "}
            <span className="font-medium text-foreground/80 whitespace-nowrap">G Labs IT Solutions</span>
          </p>
        </footer>
      </div>

      <AlertDialog open={isLogoutOpen} onOpenChange={setIsLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Logout</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to logout? You will need to sign in again to access the workspace.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isLoggingOut}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleLogout();
              }}
              disabled={isLoggingOut}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isLoggingOut ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Logging out...
                </>
              ) : (
                "Logout"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
