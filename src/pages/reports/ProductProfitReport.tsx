import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ArrowDown } from "lucide-react";
import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import { ProductProfitReport as Report, ProductProfitRow, formatPercent, profitClass } from "./reports";

interface Props {
  report: Report;
}

type SortKey = "profit" | "sales" | "margin" | "quantity";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "profit", label: "Profit" },
  { key: "sales", label: "Sales" },
  { key: "margin", label: "Margin" },
  { key: "quantity", label: "Qty Sold" },
];

// Profit per product sold in the period: best earners first, sortable, with a search box
export default function ProductProfitReport({ report }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>("profit");
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const value = (row: ProductProfitRow) => row[sortKey] ?? -Infinity;
    return report.products
      .filter((row) => !term || `${row.product_name} ${row.variant_name ?? ""} ${row.sku ?? ""}`.toLowerCase().includes(term))
      .sort((a, b) => value(b) - value(a));
  }, [report.products, sortKey, search]);

  const losing = report.products.filter((row) => row.profit < 0).length;

  return (
    <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border bg-muted/20">
        <div className="text-sm">
          <span className="font-semibold">{report.products.length}</span>{" "}
          <span className="text-muted-foreground">{report.products.length === 1 ? "product" : "products"} sold</span>
          {losing > 0 && <span className="ml-2 text-red-600 dark:text-red-400">{losing} at a loss</span>}
        </div>
        <Input className="h-9 max-w-xs" placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr>
              <th className="px-6 py-3 font-medium">#</th>
              <th className="px-6 py-3 font-medium">PRODUCT</th>
              {SORTS.map((sort) => (
                <th key={sort.key} className="px-6 py-3 font-medium text-right">
                  <button
                    type="button"
                    onClick={() => setSortKey(sort.key)}
                    className={`inline-flex items-center gap-1 uppercase ${sortKey === sort.key ? "text-foreground" : "hover:text-foreground"}`}
                  >
                    {sort.label}
                    {sortKey === sort.key && <ArrowDown className="h-3 w-3" />}
                  </button>
                </th>
              ))}
              <th className="px-6 py-3 font-medium text-right">COST</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-muted-foreground">No products sold in this period.</td>
              </tr>
            ) : (
              rows.map((row, index) => (
                <tr key={row.product_variant_id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-3 text-muted-foreground">{index + 1}</td>
                  <td className="px-6 py-3">
                    <div className="font-medium">{row.product_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {[row.variant_name, row.sku].filter(Boolean).join(" · ")}
                      {` · ${row.order_count} ${row.order_count === 1 ? "order" : "orders"}`}
                    </div>
                  </td>
                  <td className={`px-6 py-3 text-right whitespace-nowrap font-medium ${profitClass(row.profit)}`}>{formatMoney(row.profit)}</td>
                  <td className="px-6 py-3 text-right whitespace-nowrap">{formatMoney(row.sales)}</td>
                  <td className={`px-6 py-3 text-right whitespace-nowrap ${row.margin !== null && row.margin < 0 ? "text-red-600 dark:text-red-400" : ""}`}>
                    {formatPercent(row.margin)}
                  </td>
                  <td className="px-6 py-3 text-right whitespace-nowrap">{formatQty(row.quantity)}</td>
                  <td className="px-6 py-3 text-right whitespace-nowrap text-muted-foreground">{formatMoney(row.cost)}</td>
                </tr>
              ))
            )}
          </tbody>
          {report.products.length > 0 && (
            <tfoot className="bg-muted/30 font-semibold">
              <tr>
                <td className="px-6 py-3" colSpan={2}>Total</td>
                <td className={`px-6 py-3 text-right whitespace-nowrap ${profitClass(report.totals.profit)}`}>{formatMoney(report.totals.profit)}</td>
                <td className="px-6 py-3 text-right whitespace-nowrap">{formatMoney(report.totals.sales)}</td>
                <td className="px-6 py-3 text-right whitespace-nowrap">{formatPercent(report.totals.margin)}</td>
                <td className="px-6 py-3 text-right whitespace-nowrap">{formatQty(report.totals.quantity)}</td>
                <td className="px-6 py-3 text-right whitespace-nowrap">{formatMoney(report.totals.cost)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="px-6 py-3 text-xs text-muted-foreground border-t border-border">
        Sales are each product's line totals (customizations included) less its share of the order discount. Delivery fees
        aren't a product's, so they're only in the Profit &amp; Loss.
      </p>
    </Card>
  );
}
