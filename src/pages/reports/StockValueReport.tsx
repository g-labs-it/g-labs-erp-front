import { useState } from "react";
import { Card } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";
import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import { StockValueReport as Report } from "./reports";

interface Props {
  report: Report;
}

// What the stock on hand is worth today at average cost: products and raw materials, biggest first
export default function StockValueReport({ report }: Props) {
  const [tab, setTab] = useState<"products" | "raw">("products");

  const cards = [
    { key: "products" as const, label: "Products", value: report.products_total, count: report.products.length },
    { key: "raw" as const, label: "Raw Materials", value: report.raw_materials_total, count: report.raw_materials.length },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5 shadow-[var(--shadow-soft)]">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total Stock Value</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{formatMoney(report.total)}</p>
          <p className="text-xs text-muted-foreground">Today, at average cost</p>
        </Card>
        {cards.map((card) => (
          <button key={card.key} type="button" onClick={() => setTab(card.key)} className="text-left">
            <Card className={`p-5 h-full shadow-[var(--shadow-soft)] transition-shadow hover:shadow-[var(--shadow-elegant)] ${tab === card.key ? "ring-2 ring-primary" : ""}`}>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{card.label}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight">{formatMoney(card.value)}</p>
              <p className="text-xs text-muted-foreground">{card.count} in stock</p>
            </Card>
          </button>
        ))}
      </div>

      {report.uncosted_count > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{report.uncosted_count} {report.uncosted_count === 1 ? "item has" : "items have"} stock but no average cost yet, so they're valued at 0.</span>
        </div>
      )}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">#</th>
                <th className="px-6 py-3 font-medium">{tab === "products" ? "PRODUCT" : "RAW MATERIAL"}</th>
                <th className="px-6 py-3 font-medium text-right">IN STOCK</th>
                <th className="px-6 py-3 font-medium text-right">AVG COST</th>
                <th className="px-6 py-3 font-medium text-right">VALUE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {tab === "products" ? (
                report.products.length === 0 ? (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">No products in stock.</td></tr>
                ) : report.products.map((row, index) => (
                  <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-3 text-muted-foreground">{index + 1}</td>
                    <td className="px-6 py-3">
                      <div className="font-medium">{row.product_name}</div>
                      <div className="text-xs text-muted-foreground">{[row.variant_name, row.sku].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">{formatQty(row.stock_quantity)} {row.unit}</td>
                    <td className="px-6 py-3 text-right whitespace-nowrap text-muted-foreground">{row.average_cost === null ? "-" : formatMoney(row.average_cost)}</td>
                    <td className="px-6 py-3 text-right whitespace-nowrap font-medium">{formatMoney(row.value)}</td>
                  </tr>
                ))
              ) : (
                report.raw_materials.length === 0 ? (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-muted-foreground">No raw materials in stock.</td></tr>
                ) : report.raw_materials.map((row, index) => (
                  <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-3 text-muted-foreground">{index + 1}</td>
                    <td className="px-6 py-3">
                      <div className="font-medium">{row.name}</div>
                      <div className="text-xs text-muted-foreground font-mono">{row.code}</div>
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">{formatQty(row.stock_quantity)} {row.unit}</td>
                    <td className="px-6 py-3 text-right whitespace-nowrap text-muted-foreground">{row.average_cost === null ? "-" : formatMoney(row.average_cost)}</td>
                    <td className="px-6 py-3 text-right whitespace-nowrap font-medium">{formatMoney(row.value)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
