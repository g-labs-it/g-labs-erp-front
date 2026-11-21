import { ReactNode, useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import {
  AlarmClock,
  ArrowRight,
  Boxes,
  Building2,
  ClipboardCheck,
  Factory,
  Hourglass,
  Loader2,
  PackageOpen,
  Receipt,
  ShoppingBag,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage } from "@/lib/apiErrors";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney, formatQty, variantTitle } from "@/pages/catalogue/catalogue";
import {
  DELIVERY_METHOD_PICKUP,
  ORDER_STATUSES,
  ORDER_STATUS_STYLES,
  PAYMENT_STATUS_STYLES,
  STATUS_CONFIRMED,
  STATUS_DISPATCHED,
  STATUS_IN_PRODUCTION,
  STATUS_PENDING,
  STATUS_READY_TO_DISPATCH,
  dueLabel,
  formatDate,
  formatDateTime,
} from "@/pages/orders/orders";
import { PRODUCTION_STATUS_DRAFT, PRODUCTION_STATUS_IN_PROGRESS, PRODUCTION_STATUS_STYLES } from "@/pages/production/production";
import OrderDetailsDialog from "@/pages/orders/OrderDetailsDialog";
import DashboardProfit from "@/pages/reports/DashboardProfit";
import { ProductProfitReport, thisMonth } from "@/pages/reports/reports";
import SalesTrendChart from "./dashboard/SalesTrendChart";
import { Dashboard as DashboardData, countOf } from "./dashboard/dashboard";

// Open order statuses, in the order an order moves through them
const PIPELINE_STATUSES = [STATUS_PENDING, STATUS_CONFIRMED, STATUS_IN_PRODUCTION, STATUS_READY_TO_DISPATCH, STATUS_DISPATCHED];

const DUE_ROW_CLASS =
  "flex w-full items-center justify-between gap-3 bg-red-50 px-5 py-2.5 text-left text-sm transition-colors hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/60";

interface StatTileProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon: typeof ShoppingBag;
  tone: string;
  alert?: boolean;
}

function StatTile({ label, value, sub, icon: Icon, tone, alert }: StatTileProps) {
  return (
    <Card
      className={`p-5 shadow-[var(--shadow-soft)] transition-shadow hover:shadow-[var(--shadow-elegant)] ${
        alert ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40" : ""
      }`}
    >
      <div className="flex items-start justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${alert ? "text-red-600 dark:text-red-400" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </Card>
  );
}

interface PanelProps {
  title: string;
  link?: { to: string; label: string };
  children: ReactNode;
  className?: string;
}

function Panel({ title, link, children, className = "" }: PanelProps) {
  return (
    <Card className={`flex flex-col p-0 shadow-[var(--shadow-soft)] overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3">
        <h2 className="font-semibold">{title}</h2>
        {link && (
          <Link to={link.to} className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
            {link.label} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
      <div className="flex-1">{children}</div>
    </Card>
  );
}

function EmptyRow({ children }: { children: ReactNode }) {
  return <div className="px-5 py-8 text-center text-sm text-muted-foreground">{children}</div>;
}

function Badge({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${className ?? ""}`}>{children}</span>
  );
}

// The best-selling products this month (`view profit report`)
function TopProducts() {
  const canView = usePermission("view profit report");
  const [report, setReport] = useState<ProductProfitReport | null>(null);

  useEffect(() => {
    if (!canView) return;
    const { from, to } = thisMonth();
    api.get("/reports/product-profit", { params: { date_from: from, date_to: to } })
      .then((res) => setReport(res.data?.data))
      .catch((err) => console.error("Failed to load this month's top products", err));
  }, [canView]);

  if (!canView) return null;

  const products = [...(report?.products || [])].sort((a, b) => b.sales - a.sales).slice(0, 6);

  return (
    <Panel title="Top Products This Month" link={{ to: "/reports", label: "Reports" }}>
      {!report ? (
        <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
      ) : products.length === 0 ? (
        <EmptyRow>No sales this month yet.</EmptyRow>
      ) : (
        <ul className="divide-y divide-border">
          {products.map((product) => (
            <li key={product.product_variant_id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
              <div className="min-w-0">
                <div className="truncate font-medium">
                  {product.product_name}{product.variant_name ? ` - ${product.variant_name}` : ""}
                </div>
                <div className="text-xs text-muted-foreground">{formatQty(product.quantity)} sold · {product.order_count} orders</div>
              </div>
              <div className="whitespace-nowrap font-medium">{formatMoney(product.sales)}</div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// The tenant's dashboard (/): today's work, this month's profit, sales, orders and production due
// soon, recent orders, top products and low stock. Each part only shows with its module's permission.
export default function Dashboard() {
  const { user } = useAuth();
  const tenantId = getEffectiveTenantId(user);
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewingOrderId, setViewingOrderId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!tenantId) {
      setData(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get("/dashboard");
      setData(res.data?.data || null);
    } catch (err) {
      console.error("Failed to load the dashboard", err);
      toast.error(errorMessage(err, "Failed to load the dashboard"));
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm text-muted-foreground">Welcome back, {user?.name}</p>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      </div>
      {data && (
        <p className="text-sm text-muted-foreground">
          {new Date(`${data.today}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </p>
      )}
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view its dashboard.</p>
        </div>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      </div>
    );
  }

  const orders = data?.orders ?? null;
  const customers = data?.customers ?? null;
  const production = data?.production ?? null;
  const rawMaterials = data?.raw_materials ?? null;
  const alertDays = data?.collection_alert_days ?? 3;
  const openOrderCount = countOf(orders?.status_counts, ...PIPELINE_STATUSES);
  const maxPipeline = Math.max(1, ...PIPELINE_STATUSES.map((status) => countOf(orders?.status_counts, status)));
  const trendTotal = orders?.sales_trend.reduce((sum, day) => sum + day.sales, 0) ?? 0;
  const trendOrders = orders?.sales_trend.reduce((sum, day) => sum + day.order_count, 0) ?? 0;

  return (
    <div className="space-y-6">
      {header}

      {/* Today's work */}
      {(orders || customers || production || rawMaterials) && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {customers && (
            <StatTile
              label="Customers"
              value={customers.total.toLocaleString()}
              sub={`${customers.since.toLocaleString()} new this month`}
              icon={Users}
              tone="text-indigo-500 bg-indigo-500/10"
            />
          )}
          {orders && (
            <>
              <StatTile
                label="Orders"
                value={orders.counts.total.toLocaleString()}
                sub={`${orders.counts.since.toLocaleString()} this month`}
                icon={Receipt}
                tone="text-sky-500 bg-sky-500/10"
              />
              <StatTile
                label="New Today"
                value={orders.created_today.count}
                sub={`Rs. ${formatMoney(orders.created_today.total)}`}
                icon={ShoppingBag}
                tone="text-blue-500 bg-blue-500/10"
              />
              <StatTile
                label="To Confirm"
                value={countOf(orders.status_counts, STATUS_PENDING)}
                sub="Pending orders"
                icon={Hourglass}
                tone="text-amber-500 bg-amber-500/10"
              />
              <StatTile
                label="To Prepare"
                value={countOf(orders.status_counts, STATUS_CONFIRMED, STATUS_IN_PRODUCTION, STATUS_READY_TO_DISPATCH)}
                sub="Confirmed, in production or ready"
                icon={ClipboardCheck}
                tone="text-teal-500 bg-teal-500/10"
              />
              <StatTile
                label={`Due in ${alertDays} Days`}
                value={orders.due_count}
                sub={orders.due_count > 0 ? "Collection or delivery is close or passed" : "Nothing due soon"}
                icon={AlarmClock}
                tone="text-red-500 bg-red-500/10"
                alert={orders.due_count > 0}
              />
            </>
          )}
          {production && (
            <StatTile
              label="In Production"
              value={countOf(production.status_counts, PRODUCTION_STATUS_DRAFT, PRODUCTION_STATUS_IN_PROGRESS)}
              sub={`${countOf(production.status_counts, PRODUCTION_STATUS_IN_PROGRESS)} in progress, ${countOf(production.status_counts, PRODUCTION_STATUS_DRAFT)} draft`}
              icon={Factory}
              tone="text-purple-500 bg-purple-500/10"
            />
          )}
          {rawMaterials && (
            <StatTile
              label="Low Stock"
              value={rawMaterials.low_stock.count}
              sub="Raw materials at or below reorder level"
              icon={Boxes}
              tone="text-orange-500 bg-orange-500/10"
            />
          )}
        </div>
      )}

      <DashboardProfit />

      {orders && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Panel title="Sales, Last 30 Days" className="lg:col-span-2">
            <div className="px-5 pt-4">
              <p className="text-2xl font-semibold tracking-tight">Rs. {formatMoney(trendTotal)}</p>
              <p className="text-xs text-muted-foreground">{trendOrders} {trendOrders === 1 ? "order" : "orders"} sold</p>
            </div>
            <div className="px-3 pb-4 pt-2">
              <SalesTrendChart data={orders.sales_trend} />
            </div>
          </Panel>

          <Panel title="Open Orders" link={{ to: "/orders", label: "Orders" }}>
            <div className="px-5 pt-4">
              <p className="text-2xl font-semibold tracking-tight">{openOrderCount}</p>
              <p className="text-xs text-muted-foreground">Not yet delivered</p>
            </div>
            <ul className="space-y-3 px-5 py-4">
              {PIPELINE_STATUSES.map((status) => {
                const count = countOf(orders.status_counts, status);
                return (
                  <li key={status} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <Badge className={ORDER_STATUS_STYLES[status]}>{ORDER_STATUSES[status]}</Badge>
                      <span className="font-medium">{count}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted">
                      <div
                        className="h-1.5 rounded-full bg-[hsl(var(--primary-glow))]"
                        style={{ width: `${(count / maxPipeline) * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      )}

      {(orders || production) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {orders && (
            <Panel title={`Orders Due in ${alertDays} Days`} link={{ to: "/orders", label: "Orders" }}>
              {orders.due.length === 0 ? (
                <EmptyRow>No orders to collect or deliver in the next {alertDays} days.</EmptyRow>
              ) : (
                <ul className="divide-y divide-border">
                  {orders.due.map((order) => (
                    <li key={order.id}>
                      <button type="button" onClick={() => setViewingOrderId(order.id)} className={DUE_ROW_CLASS}>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium text-primary">{order.code}</span>
                            <Badge className={ORDER_STATUS_STYLES[order.status]}>{order.status_label}</Badge>
                          </div>
                          <div className="truncate text-xs text-muted-foreground">{order.recipient_name}</div>
                        </div>
                        {order.delivery_date && (
                          <div className="whitespace-nowrap text-right text-xs">
                            <div className="font-medium text-red-600 dark:text-red-400">{dueLabel(order.delivery_date)}</div>
                            <div className="text-muted-foreground">
                              {order.delivery_method === DELIVERY_METHOD_PICKUP ? "Collect" : "Deliver"} {formatDate(order.delivery_date)}
                            </div>
                          </div>
                        )}
                      </button>
                    </li>
                  ))}
                  {orders.due_count > orders.due.length && (
                    <li className="px-5 py-2 text-center text-xs text-muted-foreground">
                      and {orders.due_count - orders.due.length} more
                    </li>
                  )}
                </ul>
              )}
            </Panel>
          )}

          {production && (
            <Panel title={`Production Due in ${alertDays} Days`} link={{ to: "/production", label: "Production" }}>
              {production.due.length === 0 ? (
                <EmptyRow>No production for orders due in the next {alertDays} days.</EmptyRow>
              ) : (
                <ul className="divide-y divide-border">
                  {production.due.map((productionOrder) => (
                    <li key={productionOrder.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/production?view=${productionOrder.id}`)}
                        className={DUE_ROW_CLASS}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium text-primary">{productionOrder.code}</span>
                            <Badge className={PRODUCTION_STATUS_STYLES[productionOrder.status]}>{productionOrder.status_label}</Badge>
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {productionOrder.product_variant ? variantTitle(productionOrder.product_variant) : "-"} ×{" "}
                            {formatQty(productionOrder.quantity)}
                            {productionOrder.order ? ` · ${productionOrder.order.code}` : ""}
                          </div>
                        </div>
                        {productionOrder.order?.delivery_date && (
                          <div className="whitespace-nowrap text-right text-xs">
                            <div className="font-medium text-red-600 dark:text-red-400">{dueLabel(productionOrder.order.delivery_date)}</div>
                            <div className="text-muted-foreground">{formatDate(productionOrder.order.delivery_date)}</div>
                          </div>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {orders && (
          <Panel title="Recent Orders" link={{ to: "/orders", label: "Orders" }}>
            {orders.recent.length === 0 ? (
              <EmptyRow>No orders yet.</EmptyRow>
            ) : (
              <ul className="divide-y divide-border">
                {orders.recent.map((order) => (
                  <li key={order.id}>
                    <button
                      type="button"
                      onClick={() => setViewingOrderId(order.id)}
                      className="flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left text-sm transition-colors hover:bg-muted/30"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-medium text-primary">{order.code}</span>
                          <Badge className={ORDER_STATUS_STYLES[order.status]}>{order.status_label}</Badge>
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {order.customer?.name ?? order.recipient_name} · {formatDateTime(order.created_at)}
                        </div>
                      </div>
                      <div className="space-y-0.5 whitespace-nowrap text-right">
                        <div className="font-medium">{formatMoney(order.total)}</div>
                        <Badge className={PAYMENT_STATUS_STYLES[order.payment_status]}>{order.payment_status_label}</Badge>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        <TopProducts />

        {rawMaterials && (
          <Panel title="Low Stock Raw Materials" link={{ to: "/raw-materials", label: "Raw Materials" }}>
            {rawMaterials.low_stock.items.length === 0 ? (
              <EmptyRow>
                <PackageOpen className="mx-auto mb-2 h-6 w-6" />
                All raw materials are above their reorder level.
              </EmptyRow>
            ) : (
              <ul className="divide-y divide-border">
                {rawMaterials.low_stock.items.map((material) => (
                  <li key={material.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{material.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{material.code}</div>
                    </div>
                    <div className="whitespace-nowrap text-right text-xs">
                      <div className="font-medium text-orange-600 dark:text-orange-400">
                        {formatQty(material.stock_quantity)} {material.unit} left
                      </div>
                      <div className="text-muted-foreground">Reorder at {formatQty(material.reorder_level)}</div>
                    </div>
                  </li>
                ))}
                {rawMaterials.low_stock.count > rawMaterials.low_stock.items.length && (
                  <li className="px-5 py-2 text-center text-xs text-muted-foreground">
                    and {rawMaterials.low_stock.count - rawMaterials.low_stock.items.length} more
                  </li>
                )}
              </ul>
            )}
          </Panel>
        )}
      </div>

      <OrderDetailsDialog
        open={viewingOrderId !== null}
        onOpenChange={(open) => { if (!open) setViewingOrderId(null); }}
        orderId={viewingOrderId}
        onEdit={(orderId) => navigate(`/orders/${orderId}/edit`)}
        onChanged={load}
      />
    </div>
  );
}
