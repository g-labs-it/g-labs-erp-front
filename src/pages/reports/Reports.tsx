import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import MoneyOutReport from "./MoneyOutReport";
import ProductProfitReport from "./ProductProfitReport";
import ProfitLossReport from "./ProfitLossReport";
import StockValueReport from "./StockValueReport";
import {
  MoneyOutReport as MoneyOut,
  PERIOD_PRESETS,
  ProductProfitReport as ProductProfit,
  ProfitReport,
  StockValueReport as StockValue,
  thisMonth,
} from "./reports";

const TABS = [
  { key: "profit", label: "Profit & Loss", url: "/reports/profit", period: true },
  { key: "products", label: "Product Profit", url: "/reports/product-profit", period: true },
  { key: "money-out", label: "Money Out", url: "/reports/money-out", period: true },
  { key: "stock", label: "Stock Value", url: "/reports/stock-value", period: false },
] as const;

type TabKey = (typeof TABS)[number]["key"];
type ReportData = ProfitReport | ProductProfit | MoneyOut | StockValue;

// Reports (/reports, `view profit report`): profit and loss, profit per product, money out and stock
// value, for a period picked from presets or two dates. ?tab= opens a tab
export default function Reports() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "profit";
  const current = TABS.find((t) => t.key === tab)!;

  const [dateFrom, setDateFrom] = useState(thisMonth().from);
  const [dateTo, setDateTo] = useState(thisMonth().to);
  const [data, setData] = useState<{ tab: TabKey; report: ReportData } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!tenantId) return;
    if (current.period && (!dateFrom || !dateTo)) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    api.get(current.url, { params: current.period ? { date_from: dateFrom, date_to: dateTo } : {} })
      .then((res) => !cancelled && setData({ tab, report: res.data?.data }))
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to load the report", err);
        const message = Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to load the report");
        setError(message);
        toast.error(message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tenantId, tab, current, dateFrom, dateTo]);

  const activePreset = PERIOD_PRESETS.find((p) => {
    const range = p.range();
    return range.from === dateFrom && range.to === dateTo;
  })?.key ?? "";

  const header = (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Reports</h1>
      <p className="text-sm text-muted-foreground">How much you sold, what it cost, and what you made.</p>
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view its reports.</p>
        </div>
      </div>
    );
  }

  const report = data?.tab === tab ? data.report : null;

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-border px-4 pt-3">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setSearchParams(t.key === "profit" ? {} : { tab: t.key }, { replace: true })}
              className={`whitespace-nowrap border-b-2 px-3 pb-2 text-sm font-medium transition-colors ${
                tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {current.period ? (
          <div className="flex flex-wrap items-end gap-4 p-4 bg-muted/20">
            <div className="flex flex-wrap gap-1.5">
              {PERIOD_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => {
                    const range = preset.range();
                    setDateFrom(range.from);
                    setDateTo(range.to);
                  }}
                  className={`h-9 rounded-md border px-3 text-sm font-medium transition-colors ${
                    activePreset === preset.key
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input bg-background hover:bg-muted"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="report-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">From</Label>
                <Input id="report-from" type="date" className="h-9" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="report-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">To</Label>
                <Input id="report-to" type="date" className="h-9" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
              </div>
            </div>
          </div>
        ) : (
          <p className="p-4 bg-muted/20 text-sm text-muted-foreground">Stock value is always today's.</p>
        )}
      </Card>

      {loading && !report ? (
        <div className="py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
        </div>
      ) : error && !report ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">{error}</div>
      ) : report ? (
        <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          {tab === "profit" && <ProfitLossReport report={report as ProfitReport} />}
          {tab === "products" && <ProductProfitReport report={report as ProductProfit} />}
          {tab === "money-out" && <MoneyOutReport report={report as MoneyOut} />}
          {tab === "stock" && <StockValueReport report={report as StockValue} />}
        </div>
      ) : null}
    </div>
  );
}
