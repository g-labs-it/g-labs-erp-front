import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Factory, Layers, Loader2, Package, PackageCheck, Pencil, Undo2 } from "lucide-react";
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
  PRODUCTION_MATERIAL_RETURN_STATUSES,
  PRODUCTION_RECEIVABLE_STATUSES,
  PRODUCTION_STATUSES,
  PRODUCTION_STATUS_CANCELLED,
  PRODUCTION_STATUS_COMPLETED,
  PRODUCTION_STATUS_DRAFT,
  PRODUCTION_STATUS_IN_PROGRESS,
  PRODUCTION_STATUS_STYLES,
  PRODUCTION_TRANSITIONS,
  PRODUCTION_TRANSITION_LABELS,
  ProductionOrder,
  currentCostAmount,
  stepSupplierNames,
  productionStockNote,
} from "./production";
import ProductionReceipts from "./ProductionReceipts";
import ProductionSteps from "./ProductionSteps";
import { CHARGE_SALARY } from "@/pages/cost-types/costTypes";
import ProductionReceiveDialog from "./ProductionReceiveDialog";
import ProductionReturnDialog from "./ProductionReturnDialog";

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
  const [receiving, setReceiving] = useState(false);
  const [returning, setReturning] = useState(false);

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

  const refresh = () => {
    if (!productionOrder) return;
    fetchProductionOrder(productionOrder.id);
    onChanged();
  };

  // Completing receives whatever is still to come, unless it is closed short
  const handleStatusChange = async (receiveRemaining = true) => {
    if (!productionOrder || targetStatus === null) return;
    try {
      setStatusSaving(true);
      const res = await api.put(`/production-orders/${productionOrder.id}/status`, {
        status: targetStatus,
        receive_remaining: receiveRemaining,
      });
      toast.success(
        targetStatus === PRODUCTION_STATUS_COMPLETED
          ? "Production completed and stock updated"
          : targetStatus === PRODUCTION_STATUS_CANCELLED
            ? "Production cancelled and stock put back"
            : "Production started and raw materials taken out of stock"
      );
      if (res.data?.data?.order_note) toast.info(res.data.data.order_note);
      setTargetStatus(null);
      refresh();
    } catch (err) {
      console.error("Failed to update production status", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to update production status"));
    } finally {
      setStatusSaving(false);
    }
  };

  // Any step given to a supplier
  const supplierNames = productionOrder ? stepSupplierNames(productionOrder) : [];
  const outsourced = supplierNames.length > 0;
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
  const returnedCost = Number(productionOrder?.returned_material_cost ?? 0);
  // Cost lines at what they cost now: a supplier's step at what it is owed once done
  const extraCosts = productionOrder?.extra_costs || [];
  const currentOtherCost = productionOrder?.costs
    ? costs.reduce((sum, cost) => sum + currentCostAmount(cost), 0) + extraCosts.reduce((sum, extra) => sum + Number(extra.amount), 0)
    : otherCost;
  const totalCost = materialCost - returnedCost + currentOtherCost;
  const isCompleted = productionOrder?.status === PRODUCTION_STATUS_COMPLETED;
  const received = Number(productionOrder?.received_quantity ?? 0);
  const receivedCost = Number(productionOrder?.received_cost ?? 0);
  const remaining = Math.max(0, Math.round((quantity - received) * 1000) / 1000);
  const lossCost = Number(productionOrder?.loss_cost ?? 0);
  const hasReturns = (productionOrder?.items || []).some((item) => Number(item.returned_quantity) > 0);
  const returnable = (productionOrder?.items || []).some((item) => Number(item.quantity) - Number(item.returned_quantity) > 0);
  const canReceive = productionOrder ? PRODUCTION_RECEIVABLE_STATUSES.includes(productionOrder.status) && remaining > 0 : false;
  const canReturn = productionOrder ? PRODUCTION_MATERIAL_RETURN_STATUSES.includes(productionOrder.status) && returnable : false;
  // Cancelling is refused while a step is on a supplier bill
  const hasBilledSteps = (productionOrder?.costs || []).some((cost) => cost.supplier_bill_id);
  // Completing an order in progress with products still to come: receive them, or close it short
  const offerShort = targetStatus === PRODUCTION_STATUS_COMPLETED
    && productionOrder?.status === PRODUCTION_STATUS_IN_PROGRESS && remaining > 0;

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
            {productionOrder && outsourced && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400">
                <Factory className="h-3 w-3" /> Outsourced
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
            {(nextStatuses.length > 0 || PRODUCTION_EDITABLE_STATUSES.includes(productionOrder.status) || canReturn) && (
              <div className="flex flex-wrap items-center gap-2">
                <PermissionGuard requires="update production order status">
                  {canReceive && (
                    <Button size="sm" onClick={() => setReceiving(true)} disabled={statusSaving}>
                      <PackageCheck className="mr-1.5 h-4 w-4" />
                      {outsourced ? "Receive Products" : "Record Finished Units"}
                    </Button>
                  )}
                  {nextStatuses.map((status) => {
                    const isCancel = status === PRODUCTION_STATUS_CANCELLED;
                    const blocked = isCancel && hasBilledSteps;
                    return (
                      <Button
                        key={status}
                        size="sm"
                        variant={isCancel || (canReceive && status === PRODUCTION_STATUS_COMPLETED) ? "outline" : "default"}
                        className={isCancel ? "text-red-600 hover:text-red-700" : ""}
                        onClick={() => setTargetStatus(status)}
                        disabled={statusSaving || blocked}
                        title={blocked ? "Cancel the supplier bill first" : undefined}
                      >
                        {status === PRODUCTION_STATUS_COMPLETED && productionOrder.status === PRODUCTION_STATUS_DRAFT
                          ? "Start & Complete"
                          : PRODUCTION_TRANSITION_LABELS[status]}
                      </Button>
                    );
                  })}
                  {canReturn && (
                    <Button size="sm" variant="outline" onClick={() => setReturning(true)} disabled={statusSaving}>
                      <Undo2 className="mr-1.5 h-4 w-4" /> Return Unused Materials
                    </Button>
                  )}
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

            {hasBilledSteps && nextStatuses.includes(PRODUCTION_STATUS_CANCELLED) && (
              <p className="text-xs text-muted-foreground">A step is on a supplier bill. Cancel the bill before cancelling this production.</p>
            )}

            {targetStatus !== null && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                {offerShort ? (
                  <p className="text-sm font-medium">
                    {formatQty(remaining)} {unit} of {formatQty(quantity)} {received > 0 ? "haven't been received yet" : "are still to come"}.
                    <span className="ml-1 font-normal text-muted-foreground">
                      Receive them now and complete, or complete it short: the cost of what never arrived is kept as a loss.
                      Steps not marked done yet are counted as done for what was received.
                    </span>
                  </p>
                ) : (
                  <p className="text-sm font-medium">
                    Mark this production as <strong>{PRODUCTION_STATUSES[targetStatus].toLowerCase()}</strong>?
                    <span className="ml-1 font-normal text-muted-foreground">
                      {productionStockNote(productionOrder.status, targetStatus)}
                    </span>
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setTargetStatus(null)} disabled={statusSaving}>
                    Back
                  </Button>
                  {offerShort && (
                    <Button size="sm" variant="outline" onClick={() => handleStatusChange(false)} disabled={statusSaving}>
                      {statusSaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                      Complete Short
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={targetStatus === PRODUCTION_STATUS_CANCELLED ? "destructive" : "default"}
                    onClick={() => handleStatusChange(true)}
                    disabled={statusSaving}
                  >
                    {statusSaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    {offerShort
                      ? `Receive ${formatQty(remaining)} & Complete`
                      : PRODUCTION_TRANSITION_LABELS[targetStatus]}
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
                {PRODUCTION_MATERIALS_ISSUED_STATUSES.includes(productionOrder.status) && (
                  <div className="space-y-1">
                    <div className="text-muted-foreground">
                      {formatQty(received)} received{remaining > 0 && !isCompleted ? `, ${formatQty(remaining)} to come` : ""}
                      {isCompleted && remaining > 0 && <span className="text-red-600 dark:text-red-400"> · {formatQty(remaining)} short</span>}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${isCompleted && remaining > 0 ? "bg-amber-500" : "bg-green-500"}`}
                        style={{ width: `${quantity > 0 ? Math.min(100, (received / quantity) * 100) : 0}%` }}
                      />
                    </div>
                  </div>
                )}
                {variant?.stock_quantity !== undefined && (
                  <div className="text-muted-foreground">{formatQty(variant.stock_quantity)} {unit} in stock now</div>
                )}
              </div>
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 font-semibold">Production</h3>
                <div>
                  <span className="text-muted-foreground">Made:</span>{" "}
                  {outsourced ? `In-house, with steps by ${supplierNames.join(", ")}` : "In-house"}
                </div>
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
                    {hasReturns && <th className="px-4 py-2 font-medium text-right">RETURNED</th>}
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
                        {hasReturns && (
                          <td className="px-4 py-2 text-right whitespace-nowrap text-muted-foreground">
                            {Number(item.returned_quantity) > 0 ? `${formatQty(item.returned_quantity)} ${rawMaterial?.unit ?? ""}` : "-"}
                          </td>
                        )}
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
                  {returnedCost > 0 && (
                    <div className="flex justify-between"><span className="text-muted-foreground">Less returned unused</span><span>-{formatMoney(returnedCost)}</span></div>
                  )}
                  {costs.map((cost) => {
                    const doneBySupplier = Boolean(cost.supplier_id && cost.done_date);
                    // What the amount is for: a supplier's done step is what they did, otherwise the
                    // units the line covers (part of the batch when the step is split)
                    const lineUnits = cost.quantity !== null ? Number(cost.quantity) : quantity;
                    const units = doneBySupplier && cost.done_quantity !== null ? cost.done_quantity : lineUnits;
                    return (
                      <div key={cost.id} className="flex justify-between gap-2">
                        <span className="text-muted-foreground">
                          {cost.cost_type?.name ?? "Cost"}
                          {cost.type === CHARGE_SALARY
                            ? " (salary)"
                            : cost.type === PRODUCTION_COST_PER_UNIT
                              ? ` (${formatMoney(cost.unit_amount)} × ${formatQty(units)})`
                              : cost.description ? ` (${cost.description})`
                                : cost.quantity !== null ? ` (batch · ${formatQty(cost.quantity)})` : " (batch)"}
                          {cost.supplier && <span className="text-purple-600 dark:text-purple-400"> · {cost.supplier.name}</span>}
                        </span>
                        <span className="whitespace-nowrap">{formatMoney(currentCostAmount(cost))}</span>
                      </div>
                    );
                  })}
                  {extraCosts.map((extra) => (
                    <div key={`extra-${extra.id}`} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{extra.description}</span>
                      <span className="whitespace-nowrap">{formatMoney(extra.amount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-border pt-1 font-semibold">
                    <span>{isCompleted ? "Total cost" : "Estimated total"}</span>
                    <span>{formatMoney(isCompleted ? productionOrder.total_cost : totalCost)}</span>
                  </div>
                  {received > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Into stock ({formatQty(received)} {unit})</span>
                      <span>{formatMoney(receivedCost)}</span>
                    </div>
                  )}
                  {isCompleted && Math.abs(lossCost) >= 0.01 && (
                    <div className={`flex justify-between ${lossCost > 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}>
                      <span>{lossCost > 0 ? `Loss (${formatQty(remaining)} not received)` : "Returned after completion"}</span>
                      <span>{formatMoney(lossCost)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-medium">
                    <span>Cost per unit</span>
                    <span>
                      {isCompleted
                        ? productionOrder.unit_cost !== null ? formatMoney(productionOrder.unit_cost) : "-"
                        : formatMoney(quantity > 0 ? totalCost / quantity : 0)}
                    </span>
                  </div>
                  {!isCompleted && productionOrder.status !== PRODUCTION_STATUS_CANCELLED && (
                    <p className="pt-1 text-[11px] text-muted-foreground">
                      {issued
                        ? "Materials at the cost when they left stock. Each delivery goes into stock at the cost still to cover, spread over what's left to come."
                        : "Estimated at today's average costs. The real cost is set when the raw materials leave stock."}
                    </p>
                  )}
                </div>
              )}
            </div>

            <ProductionReceipts productionOrder={productionOrder} canViewCost={canViewCost} onChanged={refresh} />

            <ProductionSteps productionOrder={productionOrder} canViewCost={canViewCost} onChanged={refresh} />

          </div>
        )}
      </DialogContent>
      {productionOrder && (
        <>
          <ProductionReceiveDialog open={receiving} onOpenChange={setReceiving} productionOrder={productionOrder} onSaved={refresh} />
          <ProductionReturnDialog open={returning} onOpenChange={setReturning} productionOrder={productionOrder} onSaved={refresh} />
        </>
      )}
    </Dialog>
  );
}
