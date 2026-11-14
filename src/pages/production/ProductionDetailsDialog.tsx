import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Layers, Loader2, Package, Pencil } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import PermissionGuard from "@/components/PermissionGuard";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney, formatQty, variantTitle } from "@/pages/catalogue/catalogue";
import { ORDER_STATUS_STYLES, formatDate, formatDateTime } from "@/pages/orders/orders";
import {
  PRODUCTION_COST_PER_UNIT,
  PRODUCTION_EDITABLE_STATUSES,
  PRODUCTION_MATERIALS_ISSUED_STATUSES,
  PRODUCTION_STATUSES,
  PRODUCTION_STATUS_CANCELLED,
  PRODUCTION_STATUS_COMPLETED,
  PRODUCTION_STATUS_DRAFT,
  PRODUCTION_STATUS_STYLES,
  PRODUCTION_TRANSITIONS,
  PRODUCTION_TRANSITION_LABELS,
  ProductionOrder,
  productionStockNote,
} from "./production";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productionOrderId: number | null;
  onEdit: (productionOrderId: number) => void;
  onChanged: () => void;
}

export default function ProductionDetailsDialog({ open, onOpenChange, productionOrderId, onEdit, onChanged }: Props) {
  // Costs are purchase information, so only those who can see purchases see them
  const canViewCost = usePermission("view purchase");
  const [productionOrder, setProductionOrder] = useState<ProductionOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [targetStatus, setTargetStatus] = useState<number | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);

  const fetchProductionOrder = async (id: number) => {
    try {
      setLoading(true);
      const res = await api.get(`/production-orders/${id}`);
      setProductionOrder(res.data?.data);
    } catch (err) {
      console.error("Failed to load production order", err);
      toast.error(errorMessage(err, "Failed to load production order"));
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setTargetStatus(null);
    if (open && productionOrderId) fetchProductionOrder(productionOrderId);
    else setProductionOrder(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, productionOrderId]);

  const handleStatusChange = async () => {
    if (!productionOrder || targetStatus === null) return;
    try {
      setStatusSaving(true);
      const res = await api.put(`/production-orders/${productionOrder.id}/status`, { status: targetStatus });
      toast.success(
        targetStatus === PRODUCTION_STATUS_COMPLETED
          ? "Production completed and stock updated"
          : targetStatus === PRODUCTION_STATUS_CANCELLED
            ? "Production cancelled and stock put back"
            : "Production started and raw materials taken out of stock"
      );
      if (res.data?.data?.order_note) toast.info(res.data.data.order_note);
      setTargetStatus(null);
      fetchProductionOrder(productionOrder.id);
      onChanged();
    } catch (err) {
      console.error("Failed to update production status", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to update production status"));
    } finally {
      setStatusSaving(false);
    }
  };

  const nextStatuses = productionOrder ? PRODUCTION_TRANSITIONS[productionOrder.status] || [] : [];
  const issued = productionOrder ? productionOrder.material_cost !== null
    && PRODUCTION_MATERIALS_ISSUED_STATUSES.includes(productionOrder.status) : false;
  const quantity = Number(productionOrder?.quantity ?? 0);
  const variant = productionOrder?.product_variant;
  const unit = variant?.product?.unit ?? "";

  // Before production starts, show what it would cost at today's average costs
  const estimatedMaterials = (productionOrder?.items || []).reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.raw_material?.average_cost ?? 0), 0
  );
  const materialCost = productionOrder?.material_cost !== null && productionOrder?.material_cost !== undefined
    ? Number(productionOrder.material_cost)
    : estimatedMaterials;
  const otherCost = Number(productionOrder?.other_cost ?? 0);
  const costs = productionOrder?.costs || [];
  const totalCost = materialCost + otherCost;
  const isFinal = productionOrder?.status === PRODUCTION_STATUS_COMPLETED && productionOrder.unit_cost !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3">
            {productionOrder ? `Production ${productionOrder.code}` : "Production"}
            {productionOrder && (
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${PRODUCTION_STATUS_STYLES[productionOrder.status] || ""}`}>
                {productionOrder.status_label}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading || !productionOrder ? (
          <div className="py-16 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          </div>
        ) : (
          <div className="space-y-6 pt-2">
            {/* Actions */}
            {(nextStatuses.length > 0 || PRODUCTION_EDITABLE_STATUSES.includes(productionOrder.status)) && (
              <div className="flex flex-wrap items-center gap-2">
                <PermissionGuard requires="update production order status">
                  {nextStatuses.map((status) => {
                    const isCancel = status === PRODUCTION_STATUS_CANCELLED;
                    return (
                      <Button
                        key={status}
                        size="sm"
                        variant={isCancel ? "outline" : "default"}
                        className={isCancel ? "text-red-600 hover:text-red-700" : ""}
                        onClick={() => setTargetStatus(status)}
                        disabled={statusSaving}
                      >
                        {status === PRODUCTION_STATUS_COMPLETED && productionOrder.status === PRODUCTION_STATUS_DRAFT
                          ? "Start & Complete"
                          : PRODUCTION_TRANSITION_LABELS[status]}
                      </Button>
                    );
                  })}
                </PermissionGuard>
                {PRODUCTION_EDITABLE_STATUSES.includes(productionOrder.status) && (
                  <PermissionGuard requires="edit production order">
                    <Button size="sm" variant="outline" onClick={() => onEdit(productionOrder.id)}>
                      <Pencil className="mr-1.5 h-4 w-4" /> Edit
                    </Button>
                  </PermissionGuard>
                )}
              </div>
            )}

            {targetStatus !== null && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                <p className="text-sm font-medium">
                  Mark this production as <strong>{PRODUCTION_STATUSES[targetStatus].toLowerCase()}</strong>?
                  <span className="ml-1 font-normal text-muted-foreground">
                    {productionStockNote(productionOrder.status, targetStatus)}
                  </span>
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setTargetStatus(null)} disabled={statusSaving}>
                    Back
                  </Button>
                  <Button
                    size="sm"
                    variant={targetStatus === PRODUCTION_STATUS_CANCELLED ? "destructive" : "default"}
                    onClick={handleStatusChange}
                    disabled={statusSaving}
                  >
                    {statusSaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    {PRODUCTION_TRANSITION_LABELS[targetStatus]}
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 font-semibold">Making</h3>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
                    {variant?.image_url ? (
                      <img src={variant.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Package className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium">{variant ? variantTitle(variant) : "-"}</div>
                    <div className="text-xs text-muted-foreground font-mono">
                      {variant?.sku}
                      {variant?.deleted_at && <span className="ml-2 font-sans text-destructive">Deleted</span>}
                    </div>
                  </div>
                </div>
                <div className="pt-2 text-base font-semibold">
                  {formatQty(productionOrder.quantity)} {unit}
                </div>
                {variant?.stock_quantity !== undefined && (
                  <div className="text-muted-foreground">{formatQty(variant.stock_quantity)} {unit} in stock now</div>
                )}
              </div>
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 font-semibold">Production</h3>
                <div><span className="text-muted-foreground">Planned:</span> {productionOrder.planned_date ? formatDate(productionOrder.planned_date) : "-"}</div>
                {productionOrder.started_at && (
                  <div><span className="text-muted-foreground">Started:</span> {formatDateTime(productionOrder.started_at)}</div>
                )}
                {productionOrder.completed_at && (
                  <div><span className="text-muted-foreground">Completed:</span> {formatDateTime(productionOrder.completed_at)}</div>
                )}
                {productionOrder.order && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">For order:</span>
                    <span className="font-mono">{productionOrder.order.code}</span>
                    {productionOrder.order.customer && <span>{productionOrder.order.customer.name}</span>}
                    {productionOrder.order.status_label && (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ORDER_STATUS_STYLES[productionOrder.order.status] || ""}`}>
                        {productionOrder.order.status_label}
                      </span>
                    )}
                  </div>
                )}
                {productionOrder.created_by && <div><span className="text-muted-foreground">By:</span> {productionOrder.created_by.name}</div>}
                {productionOrder.remarks && (
                  <div className="pt-1 whitespace-pre-wrap"><span className="text-muted-foreground">Remarks:</span> {productionOrder.remarks}</div>
                )}
              </div>
            </div>

            {/* Raw materials */}
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">RAW MATERIAL</th>
                    <th className="px-4 py-2 font-medium">QUANTITY</th>
                    {productionOrder.status === PRODUCTION_STATUS_DRAFT && <th className="px-4 py-2 font-medium text-right">IN STOCK</th>}
                    {canViewCost && <th className="px-4 py-2 font-medium text-right">{issued ? "COST" : "AVG COST"}</th>}
                    {canViewCost && <th className="px-4 py-2 font-medium text-right">TOTAL</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(productionOrder.items || []).map((item) => {
                    const rawMaterial = item.raw_material;
                    const stock = Number(rawMaterial?.stock_quantity ?? 0);
                    const short = Number(item.quantity) > stock;
                    const unitCost = issued && item.unit_cost !== null ? Number(item.unit_cost) : Number(rawMaterial?.average_cost ?? 0);
                    const lineTotal = issued && item.total_cost !== null ? Number(item.total_cost) : Number(item.quantity) * unitCost;
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-2">
                          <div className="flex items-center gap-2">
                            <Layers className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                            <div>
                              <div className="font-medium">{rawMaterial?.name ?? "Unknown raw material"}</div>
                              <div className="text-xs text-muted-foreground font-mono">
                                {rawMaterial?.code}
                                {rawMaterial?.deleted_at && <span className="ml-2 font-sans text-destructive">Deleted</span>}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          {formatQty(item.quantity)} {rawMaterial?.unit}
                          {quantity > 0 && (
                            <div className="text-xs text-muted-foreground">{formatQty(Number(item.quantity) / quantity)} each</div>
                          )}
                        </td>
                        {productionOrder.status === PRODUCTION_STATUS_DRAFT && (
                          <td className={`px-4 py-2 text-right whitespace-nowrap ${short ? "text-red-600 dark:text-red-400 font-medium" : "text-muted-foreground"}`}>
                            {formatQty(stock)} {rawMaterial?.unit}
                          </td>
                        )}
                        {canViewCost && <td className="px-4 py-2 text-right whitespace-nowrap text-muted-foreground">{formatMoney(unitCost)}</td>}
                        {canViewCost && <td className="px-4 py-2 text-right whitespace-nowrap">{formatMoney(lineTotal)}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {canViewCost && (
                <div className="ml-auto max-w-sm space-y-1 border-t border-border p-4 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Materials</span><span>{formatMoney(materialCost)}</span></div>
                  {costs.map((cost) => (
                    <div key={cost.id} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">
                        {cost.cost_type?.name ?? "Cost"}
                        {cost.type === PRODUCTION_COST_PER_UNIT
                          ? ` (${formatMoney(cost.unit_amount)} × ${formatQty(quantity)})`
                          : cost.description ? ` (${cost.description})` : " (extra)"}
                      </span>
                      <span className="whitespace-nowrap">{formatMoney(cost.amount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-border pt-1 font-semibold">
                    <span>{isFinal ? "Total cost" : "Estimated total"}</span>
                    <span>{formatMoney(isFinal ? productionOrder.total_cost : totalCost)}</span>
                  </div>
                  <div className="flex justify-between font-medium">
                    <span>Cost per unit</span>
                    <span>{formatMoney(isFinal ? productionOrder.unit_cost : quantity > 0 ? totalCost / quantity : 0)}</span>
                  </div>
                  {!isFinal && productionOrder.status !== PRODUCTION_STATUS_CANCELLED && (
                    <p className="pt-1 text-[11px] text-muted-foreground">
                      {issued
                        ? "Materials at the cost when production started. Final once completed."
                        : "Estimated at today's average costs. The real cost is set when you start production."}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
