import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Factory } from "lucide-react";
import { usePermission } from "@/hooks/usePermission";
import { formatQty } from "@/pages/catalogue/catalogue";
import { Order, itemTitle } from "@/pages/orders/orders";
import ProductionFormDialog from "./ProductionFormDialog";
import ProductionDetailsDialog from "./ProductionDetailsDialog";
import { PRODUCTION_STATUS_CANCELLED, PRODUCTION_STATUS_STYLES } from "./production";

// Customer order statuses a production order can be linked to (ProductionOrderConstant::LINKABLE_ORDER_STATUSES)
const LINKABLE_ORDER_STATUSES = [1, 2, 3];

interface Props {
  order: Order;
  // The order changes when its production starts or completes
  onChanged: () => void;
}

// The production orders making a customer order's products, and a button to start one for each
// manufactured item not fully covered yet
export default function OrderProductionSection({ order, onChanged }: Props) {
  const canView = usePermission("view production order");
  const canCreate = usePermission("create production order");
  const [formFor, setFormFor] = useState<{ productVariantId: number; quantity: number } | null>(null);
  const [detailsId, setDetailsId] = useState<number | null>(null);

  const productionOrders = order.production_orders || [];
  const manufacturedItems = (order.items || []).filter((item) => item.product_variant?.product?.is_manufacturable);
  if (!canView || (productionOrders.length === 0 && manufacturedItems.length === 0)) return null;

  const linkable = LINKABLE_ORDER_STATUSES.includes(order.status);
  // How much of each variant is already being made (cancelled ones don't count)
  const planned = (productVariantId: number) =>
    productionOrders
      .filter((p) => p.product_variant_id === productVariantId && p.status !== PRODUCTION_STATUS_CANCELLED)
      .reduce((sum, p) => sum + Number(p.quantity), 0);
  const titleFor = (productVariantId: number) => {
    const item = (order.items || []).find((i) => i.product_variant_id === productVariantId);
    return item ? itemTitle(item) : "Product";
  };

  return (
    <div className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Factory className="h-4 w-4" /> Production
      </h3>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm text-left">
          <tbody className="divide-y divide-border">
            {productionOrders.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2 whitespace-nowrap">
                  <button type="button" className="font-mono font-medium text-primary hover:underline" onClick={() => setDetailsId(p.id)}>
                    {p.code}
                  </button>
                </td>
                <td className="px-4 py-2">{titleFor(p.product_variant_id)}</td>
                <td className="px-4 py-2 whitespace-nowrap text-right">{formatQty(p.quantity)}</td>
                <td className="px-4 py-2 text-right">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PRODUCTION_STATUS_STYLES[p.status] || ""}`}>
                    {p.status_label}
                  </span>
                </td>
              </tr>
            ))}
            {linkable && canCreate && manufacturedItems.map((item) => {
              const remaining = Number(item.quantity) - planned(item.product_variant_id);
              if (remaining <= 0) return null;
              return (
                <tr key={`make-${item.id}`} className="bg-muted/20">
                  <td className="px-4 py-2 text-muted-foreground" colSpan={2}>
                    {itemTitle(item)}: {formatQty(remaining)} not planned yet
                  </td>
                  <td className="px-4 py-2 text-right" colSpan={2}>
                    <Button size="sm" variant="outline" onClick={() => setFormFor({ productVariantId: item.product_variant_id, quantity: remaining })}>
                      <Factory className="mr-1.5 h-4 w-4" /> Make {formatQty(remaining)}
                    </Button>
                  </td>
                </tr>
              );
            })}
            {productionOrders.length === 0 && !(linkable && canCreate) && (
              <tr>
                <td className="px-4 py-3 text-center text-muted-foreground">No production orders.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {productionOrders.length > 0 && (
        <p className="text-xs text-muted-foreground">
          The order moves to In Production when production starts (if confirmed), and is confirmed and made ready to dispatch when all of it is completed.
        </p>
      )}

      <ProductionFormDialog
        open={formFor !== null}
        onOpenChange={(open) => !open && setFormFor(null)}
        productionOrderId={null}
        initial={formFor ? {
          order: { id: order.id, code: order.code, status: order.status, status_label: order.status_label, customer: order.customer ?? null },
          ...formFor,
        } : null}
        onSaved={(id) => {
          onChanged();
          if (id) setDetailsId(id);
        }}
      />
      <ProductionDetailsDialog
        open={detailsId !== null}
        onOpenChange={(open) => !open && setDetailsId(null)}
        productionOrderId={detailsId}
        onEdit={() => setDetailsId(null)}
        onChanged={onChanged}
      />
    </div>
  );
}

