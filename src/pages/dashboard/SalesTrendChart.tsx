import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/pages/catalogue/catalogue";
import { SalesDay } from "./dashboard";

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

// Compact money for the axis: 1.2K, 150K, 1.5M
const compactMoney = (value: number) =>
  value.toLocaleString(undefined, { notation: "compact", maximumFractionDigits: 1 });

interface TooltipProps {
  active?: boolean;
  payload?: { payload: SalesDay }[];
}

function SalesTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const day = payload[0].payload;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="font-medium text-foreground">{dayLabel(day.date)}</div>
      <div className="mt-1 text-foreground">Rs. {formatMoney(day.sales)}</div>
      <div className="text-muted-foreground">
        {day.order_count} {day.order_count === 1 ? "order" : "orders"}
      </div>
    </div>
  );
}

// Daily sales (orders by sold date, as in the profit report): one series, so no legend; the hover
// tooltip gives the exact amount and order count
export default function SalesTrendChart({ data }: { data: SalesDay[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis
            dataKey="date"
            tickFormatter={dayLabel}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={24}
            tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          />
          <YAxis
            tickFormatter={compactMoney}
            tickLine={false}
            axisLine={false}
            width={44}
            tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          />
          <Tooltip content={<SalesTooltip />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.6 }} />
          <Bar dataKey="sales" fill="hsl(var(--primary-glow))" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
