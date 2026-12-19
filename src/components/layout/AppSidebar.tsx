import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, Settings, Gift, LogOut, ChevronRight,
  Activity, ChevronLeft, Loader2, Building, Contact, Package, ShoppingCart, FileText, ClipboardList, Truck, Layers, ScrollText, Factory, Handshake, Receipt, BarChart3, MessageCircle,
} from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useAuth, isPlatformStaff, getEffectiveTenantId } from "@/context/AuthContext";
import api from "@/lib/api";
import { checkPermission } from "@/hooks/usePermission";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { CHAT_STATUS } from "@/pages/whatsapp/whatsapp";

interface NavItem {
  title: string;
  url: string;
  icon?: any;
  permission?: string | string[];
  items?: NavItem[];
}

const items: NavItem[] = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard, permission: "view dashboard" },
  { title: "WhatsApp", url: "/whatsapp", icon: MessageCircle, permission: "view whatsapp conversation" },
  { title: "Customers", url: "/customers", icon: Contact, permission: "view customer" },
  { title: "Orders", url: "/orders", icon: ShoppingCart, permission: "view order" },
  { title: "Quotations", url: "/quotations", icon: ClipboardList, permission: "view quotation" },
  { title: "Invoices", url: "/invoices", icon: FileText, permission: "view invoice" },
  {
    title: "Catalogue",
    icon: Package,
    url: "/products",
    permission: ["view product", "view product category", "view customization"],
    items: [
      { title: "Products", url: "/products", permission: "view product" },
      { title: "Categories", url: "/product-categories", permission: "view product category" },
      { title: "Customizations", url: "/customizations", permission: "view customization" },
      { title: "Stock", url: "/stock", permission: "view product" },
    ],
  },
  { title: "Raw Materials", url: "/raw-materials", icon: Layers, permission: "view raw material" },
  { title: "Recipes", url: "/recipes", icon: ScrollText, permission: "view recipe" },
  { title: "Production", url: "/production", icon: Factory, permission: "view production order" },
  { title: "Purchases", url: "/purchases", icon: Truck, permission: "view purchase" },
  {
    title: "Supplier",
    icon: Handshake,
    url: "/suppliers",
    permission: ["view supplier", "view supplier bill"],
    items: [
      { title: "Suppliers", url: "/suppliers", permission: "view supplier" },
      { title: "Supplier Bills", url: "/supplier-bills", permission: "view supplier bill" },
    ],
  },
  { title: "Expenses", url: "/expenses", icon: Receipt, permission: "view expense" },
  { title: "Reports", url: "/reports", icon: BarChart3, permission: "view profit report" },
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
  { title: "Activity Logs", url: "/activity-logs", icon: Activity, permission: "view activity log" },
  {
    title: "Settings",
    url: "/settings",
    icon: Settings,
    permission: ["view tenant setting", "view tenant integration", "view whatsapp setting"],
  },
];

const adminItems: NavItem[] = [
  { title: "Tenants", url: "/admin/tenants", icon: Building, permission: "view tenant" },
];

export function AppSidebar({ isMobile = false }: { isMobile?: boolean }) {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [whatsappWaiting, setWhatsappWaiting] = useState(0);

  // Chats the bot handed to staff, shown as a count on the WhatsApp menu item
  const tenantId = getEffectiveTenantId(user);
  const canViewWhatsapp = checkPermission(user, "view whatsapp conversation");
  useEffect(() => {
    if (!tenantId || !canViewWhatsapp) {
      setWhatsappWaiting(0);
      return;
    }
    const load = () => api.get("/whatsapp-conversations/summary")
      .then((res) => setWhatsappWaiting(res.data?.data?.statuses?.[CHAT_STATUS.WAITING_STAFF] ?? 0))
      .catch(() => undefined);
    load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [tenantId, canViewWhatsapp]);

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

  const userInitials = user?.email
    ? user.email.slice(0, 2).toUpperCase()
    : "U";

  // Force expanded if on mobile sheet
  const isCollapsed = isMobile ? false : collapsed;

  const NavItemRow = ({ item }: { item: NavItem }) => {
    const active = item.url === "/" ? pathname === "/" : pathname.startsWith(item.url);
    return (
      <NavLink
        to={item.url}
        title={isCollapsed ? item.title : undefined}
        className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
          active
            ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
            : "text-slate-400 hover:bg-white/5 hover:text-white"
        }`}
      >
        {item.icon && (
          <item.icon
            className={`h-4 w-4 shrink-0 transition-colors ${
              active ? "text-white" : "text-slate-400 group-hover:text-white"
            }`}
          />
        )}
        {!isCollapsed && <span className="truncate">{item.title}</span>}
        {item.url === "/whatsapp" && whatsappWaiting > 0 && (
          <span
            className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-white ${
              isCollapsed ? "absolute -right-0.5 -top-0.5 h-4 min-w-4 px-1" : "ml-auto"
            }`}
            title={`${whatsappWaiting} chat${whatsappWaiting === 1 ? "" : "s"} need staff`}
          >
            {whatsappWaiting > 99 ? "99+" : whatsappWaiting}
          </span>
        )}
      </NavLink>
    );
  };

  return (
    <aside
      className={`relative flex h-screen flex-col border-r transition-all duration-300 ease-in-out shrink-0 ${
        !isMobile && "sticky top-0"
      } ${isCollapsed ? "w-[68px]" : "w-[280px]"}`}
      style={{
        background: "linear-gradient(180deg, #0f1c2e 0%, #0d1827 100%)",
        borderColor: "rgba(255,255,255,0.06)",
      }}
    >
      {/* Header / Logo */}
      <div
        className={`flex items-center px-4 py-4 border-b ${isCollapsed ? "justify-center" : "gap-3"}`}
        style={{ borderColor: "rgba(255,255,255,0.06)" }}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 shadow-lg shadow-blue-600/30">
          <Gift className="h-4 w-4 text-white" />
        </div>
        {!isCollapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-white tracking-wide">G LABS ERP</p>
            <p className="truncate text-[10px] text-slate-400 uppercase tracking-widest">Business Management</p>
          </div>
        )}

        {!isMobile && (
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={`shrink-0 items-center justify-center rounded-md text-slate-400 hover:text-white transition-colors ${
              isCollapsed
                ? "absolute -right-3 top-6 flex h-6 w-6 bg-slate-800 border border-slate-600 rounded-full shadow-md z-50 hover:bg-slate-700"
                : "ml-auto flex h-6 w-6 hover:bg-white/10"
            }`}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Nav Content */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden py-3 custom-sidebar-scroll">

        {/* Main Section */}
        {!isCollapsed && (
          <p className="mb-1 px-4 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Main
          </p>
        )}

        <nav className="flex flex-col gap-0.5 px-2">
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
                    defaultOpen={hasActiveChild}
                    className="group/collapsible"
                  >
                    <CollapsibleTrigger asChild>
                      <button
                        title={isCollapsed ? item!.title : undefined}
                        className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
                          hasActiveChild
                            ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
                            : "text-slate-400 hover:bg-white/5 hover:text-white"
                        }`}
                      >
                        {item!.icon && (
                          <item.icon
                            className={`h-4 w-4 shrink-0 ${
                              hasActiveChild ? "text-white" : "text-slate-400 group-hover:text-white"
                            }`}
                          />
                        )}
                        {!isCollapsed && (
                          <>
                            <span className="flex-1 truncate text-left">{item!.title}</span>
                            <ChevronRight className="ml-auto h-3.5 w-3.5 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                          </>
                        )}
                      </button>
                    </CollapsibleTrigger>
                    {!isCollapsed && (
                      <CollapsibleContent>
                        <div className="ml-3 mt-0.5 flex flex-col gap-0.5 border-l border-slate-700/50 pl-3">
                          {item!.items!.map((subItem) => {
                            const active = pathname === subItem.url || pathname.startsWith(subItem.url + "/");
                            return (
                              <NavLink
                                key={subItem.title}
                                to={subItem.url}
                                className={`rounded-md px-2 py-2 text-xs font-medium transition-colors ${
                                  active
                                    ? "text-blue-400"
                                    : "text-slate-500 hover:text-slate-300"
                                }`}
                              >
                                {subItem.title}
                              </NavLink>
                            );
                          })}
                        </div>
                      </CollapsibleContent>
                    )}
                  </Collapsible>
                );
              }

              return <NavItemRow key={item!.title} item={item!} />;
            })}
        </nav>

        {/* Super Admin Section - platform staff only, regardless of permissions. A
            tenant role could otherwise be granted a platform-only permission (e.g.
            "view tenant") by mistake via the /roles UI - this section must stay
            hidden for any user with a home tenant even if that happens. */}
        {(() => {
          if (!isPlatformStaff(user)) return null;

          const visibleAdminItems = adminItems.filter(
            (item) => !item.permission || checkPermission(user, item.permission)
          );
          if (visibleAdminItems.length === 0) return null;

          return (
            <>
              <div
                className="my-3 mx-2 border-t"
                style={{ borderColor: "rgba(255,255,255,0.06)" }}
              />
              {!isCollapsed && (
                <p className="mb-1 px-4 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                  Super Admin
                </p>
              )}
              <nav className="flex flex-col gap-0.5 px-2">
                {visibleAdminItems.map((item) => (
                  <NavItemRow key={item.title} item={item} />
                ))}
              </nav>
            </>
          );
        })()}
      </div>

      {/* Footer / User */}
      <div
        className="border-t p-3"
        style={{ borderColor: "rgba(255,255,255,0.06)" }}
      >
        <div className={`flex items-center gap-2.5 rounded-lg px-2 py-2 ${isCollapsed ? "justify-center" : ""}`}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-xs font-bold text-white shadow">
            {userInitials}
          </div>
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-slate-200">{user?.email}</p>
              <p className="text-[10px] text-slate-500">Signed in</p>
            </div>
          )}
          <button
            id="sidebar-logout"
            title="Sign out"
            onClick={() => setIsLogoutOpen(true)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-500/10 hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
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
      </div>
    </aside>
  );
}
