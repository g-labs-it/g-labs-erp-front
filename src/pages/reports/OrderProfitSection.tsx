import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Loader2, TrendingUp } from "lucide-react";
import api from "@/lib/api";
import { usePermission } from "@/hooks/usePermission";
import { errorMessage } from "@/lib/apiErrors";
import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import { OrderProfit, formatPercent, profitClass } from "./reports";

interface Props {
  orderId: number;
  // Changes when the order does (status, items), so an open section reloads
  version: string;
}

// The profit on an order, for `view profit report` users: closed to start with, loaded when opened.
// Before the items leave stock (pending) the cost is an estimate at today's average cost
export default function OrderProfitSection({ orderId, version }: Props) {
  const canView = usePermission("view profit report");
  const [open, setOpen] = useState(false);
  const [profit, setProfit] = useState<OrderProfit | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setProfit(null);
  }, [orderId, version]);

  useEffect(() => {
    if (!canView || !open || profit) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    api.get(`/reports/orders/${orderId}/profit`)
      .then((res) => !cancelled && setProfit(res.data?.data))
      .catch((err) => !cancelled && setError(errorMessage(err, "Failed to work out the profit")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [canView, open, profit, orderId]);

  if (!canView) return null;

  return (
    <div className="rounded-lg border border-border">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-sm font-semibold hover:bg-muted/30"
      >
        <span className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-muted-foreground" /> Profit
          {profit && (
            <span className={`font-normal ${profitClass(profit.profit)}`}>
              {formatMoney(profit.profit)} ({formatPercent(profit.margin)}){profit.is_estimate ? " est." : ""}
            </span>
          )}
        </span>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
      </button>
      {open && (
        <div className="border-t border-border p-4 text-sm">
          {loading && !profit ? (
            <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
          ) : error ? (
            <p className="text-destructive">{error}</p>
          ) : profit ? (
            <div className="space-y-3">
              {profit.is_estimate && (
                <p className="text-xs text-muted-foreground">
                  An estimate at today's average cost: the items haven't left stock yet. Once confirmed, they cost what
                  the batches they come from cost (a made-to-order item, its own production).
                </p>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="py-1 pr-3 font-medium">ITEM</th>
                      <th className="py-1 px-3 font-medium text-right">QTY</th>
                      <th className="py-1 px-3 font-medium text-right">SOLD FOR</th>
                      <th className="py-1 px-3 font-medium text-right">COST</th>
                      <th className="py-1 pl-3 font-medium text-right">PROFIT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {profit.items.map((item) => (
                      <tr key={item.order_item_id}>
                        <td className="py-1.5 pr-3">
                          {item.product_name}
                          {item.variant_name && <span className="text-muted-foreground"> · {item.variant_name}</span>}
                          {item.customization_cost > 0 && (
                            <div className="text-xs text-muted-foreground">incl. {formatMoney(item.customization_cost)} customizations</div>
                          )}
                          {item.batches?.map((batch) => (
                            <div key={batch.product_batch_id ?? "none"} className="text-xs text-muted-foreground">
                              <span className="font-mono">{batch.code ?? "Before batches"}</span>
                              {" · "}{formatQty(batch.quantity)} × {formatMoney(batch.unit_cost)}
                            </div>
                          ))}
                        </td>
                        <td className="py-1.5 px-3 text-right">{formatQty(item.quantity)}</td>
                        <td className="py-1.5 px-3 text-right whitespace-nowrap">{formatMoney(item.line_total)}</td>
                        <td className="py-1.5 px-3 text-right whitespace-nowrap text-muted-foreground">{formatMoney(item.cost)}</td>
                        <td className={`py-1.5 pl-3 text-right whitespace-nowrap ${profitClass(item.profit)}`}>{formatMoney(item.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ml-auto max-w-xs space-y-1 border-t border-border pt-2">
                <div className="flex justify-between"><span className="text-muted-foreground">Order total</span><span>{formatMoney(profit.total)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Cost</span><span>- {formatMoney(profit.cost)}</span></div>
                <div className={`flex justify-between font-semibold ${profitClass(profit.profit)}`}>
                  <span>Profit ({formatPercent(profit.margin)})</span><span>{formatMoney(profit.profit)}</span>
                </div>
                <p className="text-xs text-muted-foreground">The order total includes the delivery fee and the order discount.</p>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
