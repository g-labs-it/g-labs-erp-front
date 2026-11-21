import { useAuth } from "@/context/AuthContext";
import { Card } from "@/components/ui/card";
import { LayoutDashboard, Users, FileText, Sliders } from "lucide-react";
import DashboardProfit from "@/pages/reports/DashboardProfit";

export default function Dashboard() {
  const { user } = useAuth();

  const stats = [
    { label: "Users", value: "Manage users", icon: Users, color: "text-blue-500", bg: "bg-blue-500/10" },
    { label: "Roles", value: "Manage roles", icon: FileText, color: "text-purple-500", bg: "bg-purple-500/10" },
    { label: "Permissions", value: "Manage permissions", icon: Sliders, color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { label: "Activity Logs", value: "View logs", icon: LayoutDashboard, color: "text-orange-500", bg: "bg-orange-500/10" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Welcome back, {user?.name}</p>
          <h1 className="text-3xl font-semibold tracking-tight">Dashboard Overview</h1>
        </div>
      </div>

      <DashboardProfit />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-5 shadow-[var(--shadow-soft)] hover:shadow-[var(--shadow-elegant)] transition-shadow">
            <div className="flex items-start justify-between">
              <div className={`flex h-12 w-12 items-center justify-center rounded-lg ${s.bg} ${s.color}`}>
                <s.icon className="h-6 w-6" />
              </div>
            </div>
            <p className="mt-4 text-2xl font-semibold tracking-tight">{s.label}</p>
            <p className="text-sm text-muted-foreground">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card className="p-6 shadow-[var(--shadow-soft)]">
        <h2 className="text-lg font-semibold mb-4">Getting Started</h2>
        <p className="text-muted-foreground">
          Use the sidebar to navigate to different sections of the admin panel.
          You can manage users, assign roles, configure permissions, and monitor system activity logs.
        </p>
      </Card>
    </div>
  );
}
