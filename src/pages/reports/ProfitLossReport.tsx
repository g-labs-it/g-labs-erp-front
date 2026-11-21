import { Card } from "@/components/ui/card";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Receipt, ShoppingBag, Wallet } from "lucide-react";
import { formatMoney } from "@/pages/catalogue/catalogue";
import { ProfitReport, formatPercent, profitClass } from "./reports";

interface Props {
  report: ProfitReport;
}

function Row({ label, value, hint, minus, strong, className = "" }: {
  label: string; value: number; hint?: string; minus?: boolean; strong?: boolean; className?: string;
}) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-1.5 ${strong ? "font-semibold" : ""} ${className}`}>
      <span className={strong ? "" : "text-muted-foreground"}>
        {label}
        {hint && <span className="ml-1.5 text-xs text-muted-foreground font-normal">{hint}</span>}
      </span>
      <span className="whitespace-nowrap">{minus && value !== 0 ? "– " : ""}{formatMoney(value)}</span>
    </div>
  );
}

// Sales → cost of what was sold → gross profit → expenses → net profit, with cards for the four totals
export default function ProfitLossReport({ report }: Props) {
  const { sales, cost_of_sales: cost, expenses } = report;

  const cards = [
    { label: "Sales", value: sales.total, sub: `${sales.order_count} ${sales.order_count === 1 ? "order" : "orders"}`, icon: ShoppingBag, tone: "text-blue-500 bg-blue-500/10" },
    { label: "Gross Profit", value: report.gross_profit, sub: `${formatPercent(report.gross_margin)} of sales`, icon: report.gross_profit < 0 ? ArrowDownRight : ArrowUpRight, tone: "text-emerald-500 bg-emerald-500/10", profit: true },
    { label: "Expenses", value: expenses.total, sub: `${expenses.categories.length} ${expenses.categories.length === 1 ? "category" : "categories"}`, icon: Receipt, tone: "text-orange-500 bg-orange-500/10" },
    { label: "Net Profit", value: report.net_profit, sub: `${formatPercent(report.net_margin)} of sales`, icon: Wallet, tone: "text-purple-500 bg-purple-500/10", profit: true },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label} className="p-5 shadow-[var(--shadow-soft)]">
            <div className="flex items-start justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{card.label}</p>
              <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${card.tone}`}>
                <card.icon className="h-4 w-4" />
              </div>
            </div>
            <p className={`mt-2 text-2xl font-semibold tracking-tight ${card.profit ? profitClass(card.value) : ""}`}>
              {formatMoney(card.value)}
            </p>
            <p className="text-xs text-muted-foreground">{card.sub}</p>
          </Card>
        ))}
      </div>

      {cost.uncosted_items > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>
            {cost.uncosted_items} sold {cost.uncosted_items === 1 ? "item" : "items"} had no cost when they left stock (stock
            added before costing, or without a unit cost), so they count as free and the profit shows higher than it is.
            Give new stock a unit cost when you add it.
          </span>
        </div>
      )}

      <Card className="p-6 shadow-[var(--shadow-soft)] max-w-3xl">
        <h2 className="text-lg font-semibold mb-3">Profit &amp; Loss</h2>
        <div className="text-sm divide-y divide-border">
          <div className="pb-2">
            <Row label="Product sales" hint="after line discounts" value={sales.subtotal} />
            <Row label="Order discounts" value={sales.discount} minus />
            <Row label="Delivery fees charged" value={sales.delivery_fee} />
            <Row label="Sales" value={sales.total} strong />
          </div>
          <div className="py-2">
            <Row label="Cost of products sold" hint="average cost when they left stock" value={cost.products} minus />
            <Row label="Cost of customizations" value={cost.customizations} minus />
            <Row label="Cost of sales" value={cost.total} minus strong />
          </div>
          <div className="py-2">
            <Row
              label="Gross profit"
              hint={formatPercent(report.gross_margin)}
              value={report.gross_profit}
              strong
              className={profitClass(report.gross_profit)}
            />
          </div>
          <div className="py-2">
            {expenses.categories.length === 0 ? (
              <Row label="Expenses" hint="none recorded in this period" value={0} />
            ) : (
              expenses.categories.map((category) => (
                <Row key={category.expense_category_id} label={category.name} value={category.total} minus />
              ))
            )}
            <Row label="Total expenses" value={expenses.total} minus strong />
          </div>
          <div className="pt-2">
            <Row
              label="Net profit"
              hint={formatPercent(report.net_margin)}
              value={report.net_profit}
              strong
              className={`text-base ${profitClass(report.net_profit)}`}
            />
          </div>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          A sale counts on the day its items left stock (the order was confirmed). Cancelled and returned orders are left
          out. Production steps and extra costs are already inside the product cost; expenses are what you record on the
          Expenses page.
        </p>
      </Card>
    </div>
  );
}
