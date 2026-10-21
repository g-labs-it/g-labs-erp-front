import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, FileText, Users, Sliders, Settings, Sparkles, LogOut, Receipt, ChevronRight } from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarHeader, SidebarFooter, useSidebar,
  SidebarMenuSub, SidebarMenuSubItem, SidebarMenuSubButton,
} from "@/components/ui/sidebar";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/context/AuthContext";
import { checkPermission } from "@/hooks/usePermission";
import { toast } from "sonner";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface NavItem {
  title: string;
  url: string;
  icon?: any;
  permission?: string | string[];
  items?: NavItem[];
}

const items: NavItem[] = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard, permission: "view dashboard" },
  {
    title: "User Management",
    icon: Users,
    url: "/users",
    permission: ["view user", "view role", "view permission"],
    items: [
      { title: "Users", url: "/users", permission: "view user" },
      { title: "Roles", url: "/roles", permission: "view role" },
      { title: "Permissions", url: "/permissions", permission: "view permission" },
    ],
  },
  { title: "Activity Logs", url: "/activity-logs", icon: Receipt, permission: "view activity log" },
  { title: "Profile", url: "/profile", icon: Settings },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    toast.success("Signed out successfully");
    navigate("/login", { replace: true });
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[image:var(--gradient-primary)] text-primary-foreground shadow-[var(--shadow-elegant)]">
            <Sparkles className="h-4 w-4" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">React Starter</p>
              <p className="truncate text-xs text-muted-foreground">Admin panel</p>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items
                .map((item) => {
                  if (item.permission && !checkPermission(user, item.permission)) return null;

                  let finalItem = item;
                  if (item.items) {
                    const filteredSubItems = item.items.filter(
                      (subItem) => !subItem.permission || checkPermission(user, subItem.permission)
                    );
                    if (filteredSubItems.length === 0) return null;
                    finalItem = { ...item, items: filteredSubItems };
                  }
                  return finalItem;
                })
                .filter(Boolean)
                .map((item) => {
                  if (item!.items) {
                    const hasActiveChild = item!.items.some(
                      (subItem) => pathname === subItem.url || pathname.startsWith(subItem.url + "/")
                    );
                    return (
                      <Collapsible
                        key={item!.title}
                        asChild
                        defaultOpen={hasActiveChild}
                        className="group/collapsible"
                      >
                        <SidebarMenuItem>
                          <CollapsibleTrigger asChild>
                            <SidebarMenuButton tooltip={item!.title} isActive={hasActiveChild}>
                              {item!.icon && <item.icon className="h-4 w-4" />}
                              <span>{item!.title}</span>
                              <ChevronRight className="ml-auto h-4 w-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                            </SidebarMenuButton>
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <SidebarMenuSub>
                              {item!.items.map((subItem) => {
                                const active = pathname === subItem.url || pathname.startsWith(subItem.url + "/");
                                return (
                                  <SidebarMenuSubItem key={subItem.title}>
                                    <SidebarMenuSubButton asChild isActive={active}>
                                      <NavLink to={subItem.url}>
                                        <span>{subItem.title}</span>
                                      </NavLink>
                                    </SidebarMenuSubButton>
                                  </SidebarMenuSubItem>
                                );
                              })}
                            </SidebarMenuSub>
                          </CollapsibleContent>
                        </SidebarMenuItem>
                      </Collapsible>
                    );
                  }

                  const active = item!.url === "/" ? pathname === "/" : pathname.startsWith(item!.url);
                  return (
                    <SidebarMenuItem key={item!.title}>
                      <SidebarMenuButton asChild isActive={active} tooltip={item!.title}>
                        <NavLink to={item!.url} className="flex items-center gap-2">
                          {item!.icon && <item.icon className="h-4 w-4" />}
                          <span>{item!.title}</span>
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-2">
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-sidebar-foreground">{user?.email}</p>
              <p className="text-[10px] text-muted-foreground">Signed in</p>
            </div>
          )}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                id="sidebar-logout"
                title="Sign out"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirm Logout</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to logout? You will need to sign in again to access the workspace.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleLogout} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Logout</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
