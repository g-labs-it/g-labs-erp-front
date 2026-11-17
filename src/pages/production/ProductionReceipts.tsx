import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Layers, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { usePermission } from "@/hooks/usePermission";
import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import { formatDate } from "@/pages/orders/orders";
import { PRODUCTION_RECEIVABLE_STATUSES, ProductionOrder } from "./production";

interface Props {
  productionOrder: ProductionOrder;
  canViewCost: boolean;
  onChanged: () => void;
}

// The deliveries of finished products and the unused raw materials returned, under the order
export default function ProductionReceipts({ productionOrder, canViewCost, onChanged }: Props) {
  const canMoveStock = usePermission("update production order status");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const receipts = productionOrder.receipts || [];
  const returns = productionOrder.material_returns || [];
  const unit = productionOrder.product_variant?.product?.unit ?? "";
  const canDelete = canMoveStock && PRODUCTION_RECEIVABLE_STATUSES.includes(productionOrder.status);

  const deleteReceipt = async (receiptId: number) => {
    try {
      setDeleting(true);
      await api.delete(`/production-orders/${productionOrder.id}/receipts/${receiptId}`);
      toast.success("Receipt deleted and its products taken out of stock");
      setConfirmDeleteId(null);
      onChanged();
    } catch (err) {
      console.error("Failed to delete the receipt", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete the receipt"));
    } finally {
      setDeleting(false);
    }
  };

  if (receipts.length === 0 && returns.length === 0) return null;

  return (
    <div className="space-y-4">
      {receipts.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Products Received</h3>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Date</th>
                  <th className="px-4 py-2 font-medium text-right">Quantity</th>
                  {canViewCost && <th className="px-4 py-2 font-medium text-right">Cost Each</th>}
                  <th className="px-4 py-2 font-medium">Delivery Note</th>
                  <th className="px-4 py-2 font-medium">Remarks</th>
                  {canDelete && <th className="px-2 py-2 w-10"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {receipts.map((receipt) => (
                  <tr key={receipt.id}>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {formatDate(receipt.received_date)}
                      {receipt.created_by && <div className="text-xs text-muted-foreground">by {receipt.created_by.name}</div>}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap font-medium">{formatQty(receipt.quantity)} {unit}</td>
                    {canViewCost && <td className="px-4 py-2 text-right whitespace-nowrap">{formatMoney(receipt.unit_cost)}</td>}
                    <td className="px-4 py-2 font-mono text-xs">{receipt.reference || <span className="font-sans text-muted-foreground">-</span>}</td>
                    <td className="px-4 py-2 text-muted-foreground">{receipt.remarks || "-"}</td>
                    {canDelete && (
                      <td className="px-2 py-2 text-right whitespace-nowrap">
                        {confirmDeleteId === receipt.id ? (
                          <span className="inline-flex items-center gap-1">
                            <Button size="sm" variant="destructive" className="h-7 px-2" onClick={() => deleteReceipt(receipt.id)} disabled={deleting}>
                              {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete"}
                            </Button>
                            <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setConfirmDeleteId(null)} disabled={deleting}>
                              Keep
                            </Button>
                          </span>
                        ) : (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-red-500 hover:text-red-600"
                            title="Delete this receipt (recorded by mistake)"
                            onClick={() => setConfirmDeleteId(receipt.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {returns.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Unused Raw Materials Returned</h3>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Date</th>
                  <th className="px-4 py-2 font-medium">Raw Material</th>
                  <th className="px-4 py-2 font-medium text-right">Quantity</th>
                  {canViewCost && <th className="px-4 py-2 font-medium text-right">Value</th>}
                  <th className="px-4 py-2 font-medium">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {returns.map((line) => (
                  <tr key={line.id}>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {formatDate(line.returned_date)}
                      {line.created_by && <div className="text-xs text-muted-foreground">by {line.created_by.name}</div>}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span className="font-medium">{line.raw_material?.name ?? "Unknown raw material"}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">{formatQty(line.quantity)} {line.raw_material?.unit}</td>
                    {canViewCost && <td className="px-4 py-2 text-right whitespace-nowrap">{formatMoney(line.total_cost)}</td>}
                    <td className="px-4 py-2 text-muted-foreground">{line.remarks || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
