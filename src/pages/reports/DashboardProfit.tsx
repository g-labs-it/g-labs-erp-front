import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { ArrowRight, Receipt, ShoppingBag, TrendingUp, Wallet } from "lucide-react";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { formatMoney } from "@/pages/catalogue/catalogue";
import { ProfitReport, formatPercent, profitClass, thisMonth } from "./reports";

// This month's sales, gross profit, expenses and net profit on the dashboard (`view profit report`)
export default function DashboardProfit() {
  const canView = usePermission("view profit report");
  const { user } = useAuth();
  const tenantId = getEffectiveTenantId(user);
  const [report, setReport] = useState<ProfitReport | null>(null);

  useEffect(() => {
    if (!canView || !tenantId) return;
    const { from, to } = thisMonth();
    api.get("/reports/profit", { params: { date_from: from, date_to: to } })
      .then((res) => setReport(res.data?.data))
      .catch((err) => console.error("Failed to load this month's profit", err));
  }, [canView, tenantId]);

  if (!canView || !tenantId) return null;

  const cards = [
    { label: "Sales", value: report?.sales.total, sub: report ? `${report.sales.order_count} orders` : "", icon: ShoppingBag, tone: "text-blue-500 bg-blue-500/10" },
    { label: "Gross Profit", value: report?.gross_profit, sub: report ? `${formatPercent(report.gross_margin)} of sales` : "", icon: TrendingUp, tone: "text-emerald-500 bg-emerald-500/10", profit: true },
    { label: "Expenses", value: report?.expenses.total, sub: "", icon: Receipt, tone: "text-orange-500 bg-orange-500/10" },
    { label: "Net Profit", value: report?.net_profit, sub: report ? `${formatPercent(report.net_margin)} of sales` : "", icon: Wallet, tone: "text-purple-500 bg-purple-500/10", profit: true },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">This Month</h2>
        <Link to="/reports" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
          Reports <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label} className="p-5 shadow-[var(--shadow-soft)] hover:shadow-[var(--shadow-elegant)] transition-shadow">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{card.label}</p>
              <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${card.tone}`}>
                <card.icon className="h-4 w-4" />
              </div>
            </div>
            <p className={`mt-2 text-2xl font-semibold tracking-tight ${card.profit && card.value !== undefined ? profitClass(card.value) : ""}`}>
              {card.value === undefined ? "…" : formatMoney(card.value)}
            </p>
            <p className="text-xs text-muted-foreground">{card.sub}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
