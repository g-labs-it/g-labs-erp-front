import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Layers, Loader2, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import PermissionGuard from "@/components/PermissionGuard";
import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import AddPaymentDialog from "@/pages/orders/AddPaymentDialog";
import PurchaseAttachments from "./PurchaseAttachments";
import { DISCOUNT_TYPE_PERCENTAGE, PAYMENT_STATUS_STYLES, formatDate, formatDateTime, itemTitle } from "@/pages/orders/orders";
import {
  PURCHASE_PAYABLE_STATUSES,
  PURCHASE_STATUSES,
  PURCHASE_STATUS_CANCELLED,
  PURCHASE_STATUS_RECEIVED,
  PURCHASE_STATUS_STYLES,
  PURCHASE_TRANSITIONS,
  PURCHASE_TRANSITION_LABELS,
  Purchase,
  canEditPurchase,
  purchaseBalance,
} from "./purchases";

interface PurchaseDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  purchaseId: number | null;
  onEdit: (purchaseId: number) => void;
  onChanged: () => void;
}

// What a move to the target status does to stock, shown before the user confirms
function stockNote(fromStatus: number, toStatus: number): string | null {
  if (toStatus === PURCHASE_STATUS_RECEIVED) return "The items will be added to stock.";
  if (fromStatus === PURCHASE_STATUS_RECEIVED && toStatus === PURCHASE_STATUS_CANCELLED) {
    return "The items will be taken back out of stock.";
  }
  return null;
}

export default function PurchaseDetailsDialog({ open, onOpenChange, purchaseId, onEdit, onChanged }: PurchaseDetailsDialogProps) {
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [loading, setLoading] = useState(false);
  const [targetStatus, setTargetStatus] = useState<number | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);
  const [addingPayment, setAddingPayment] = useState(false);
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<number | null>(null);
  const [deletingPayment, setDeletingPayment] = useState(false);

  const fetchPurchase = async (id: number) => {
    try {
      setLoading(true);
      const res = await api.get(`/purchases/${id}`);
      setPurchase(res.data?.data);
    } catch (err) {
      console.error("Failed to load purchase", err);
      toast.error(errorMessage(err, "Failed to load purchase"));
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setTargetStatus(null);
    setConfirmDeletePaymentId(null);
    if (open && purchaseId) fetchPurchase(purchaseId);
    else setPurchase(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, purchaseId]);

  const refresh = () => {
    if (!purchase) return;
    fetchPurchase(purchase.id);
    onChanged();
  };

  const handleStatusChange = async () => {
    if (!purchase || targetStatus === null) return;
    try {
      setStatusSaving(true);
      await api.put(`/purchases/${purchase.id}/status`, { status: targetStatus });
      toast.success(
        targetStatus === PURCHASE_STATUS_RECEIVED
          ? "Purchase received and stock updated"
          : `Purchase ${PURCHASE_STATUSES[targetStatus].toLowerCase()}`
      );
      setTargetStatus(null);
      refresh();
    } catch (err) {
      console.error("Failed to update purchase status", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to update purchase status"));
    } finally {
      setStatusSaving(false);
    }
  };

  const deletePayment = async (paymentId: number) => {
    if (!purchase) return;
    try {
      setDeletingPayment(true);
      await api.delete(`/purchases/${purchase.id}/payments/${paymentId}`);
      toast.success("Payment deleted");
      setConfirmDeletePaymentId(null);
      refresh();
    } catch (err) {
      console.error("Failed to delete the payment", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete the payment"));
    } finally {
      setDeletingPayment(false);
    }
  };

  const nextStatuses = purchase ? PURCHASE_TRANSITIONS[purchase.status] || [] : [];
  const balance = purchase ? purchaseBalance(purchase) : 0;
  const canTakePayment = purchase ? PURCHASE_PAYABLE_STATUSES.includes(purchase.status) && balance > 0 : false;
  const hasPayments = purchase ? Number(purchase.paid_amount) > 0 : false;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3">
            {purchase ? `Purchase ${purchase.code}` : "Purchase"}
            {purchase && (
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${PURCHASE_STATUS_STYLES[purchase.status] || ""}`}>
                {purchase.status_label}
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading || !purchase ? (
          <div className="py-16 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          </div>
        ) : (
          <div className="space-y-6 pt-2">
            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <PermissionGuard requires="update purchase status">
                {nextStatuses.map((status) => {
                  const isCancel = status === PURCHASE_STATUS_CANCELLED;
                  const blocked = isCancel && hasPayments;
                  return (
                    <Button
                      key={status}
                      size="sm"
                      variant={isCancel ? "outline" : "default"}
                      className={isCancel ? "text-red-600 hover:text-red-700" : ""}
                      onClick={() => setTargetStatus(status)}
                      disabled={statusSaving || blocked}
                      title={blocked ? "Delete the payments before cancelling" : undefined}
                    >
                      {PURCHASE_TRANSITION_LABELS[status]}
                    </Button>
                  );
                })}
              </PermissionGuard>
              {canEditPurchase(purchase) && (
                <PermissionGuard requires="edit purchase">
                  <Button size="sm" variant="outline" onClick={() => onEdit(purchase.id)}>
                    <Pencil className="mr-1.5 h-4 w-4" /> Edit
                  </Button>
                </PermissionGuard>
              )}
              {nextStatuses.includes(PURCHASE_STATUS_CANCELLED) && hasPayments && (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  Delete the payments before cancelling this purchase.
                </span>
              )}
            </div>

            {targetStatus !== null && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                <p className="text-sm font-medium">
                  Mark this purchase as <strong>{PURCHASE_STATUSES[targetStatus].toLowerCase()}</strong>?
                  {stockNote(purchase.status, targetStatus) && (
                    <span className="ml-1 font-normal text-muted-foreground">{stockNote(purchase.status, targetStatus)}</span>
                  )}
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setTargetStatus(null)} disabled={statusSaving}>
                    Back
                  </Button>
                  <Button
                    size="sm"
                    variant={targetStatus === PURCHASE_STATUS_CANCELLED ? "destructive" : "default"}
                    onClick={handleStatusChange}
                    disabled={statusSaving}
                  >
                    {statusSaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    {PURCHASE_TRANSITION_LABELS[targetStatus]}
                  </Button>
                </div>
              </div>
            )}

            {/* Supplier and purchase */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 font-semibold">Supplier</h3>
                <div className="font-medium">
                  {purchase.supplier?.name}{" "}
                  <span className="font-mono text-xs font-normal text-muted-foreground">{purchase.supplier?.code}</span>
                </div>
                {purchase.supplier?.contact_person && <div>{purchase.supplier.contact_person}</div>}
                {(purchase.supplier?.phone || purchase.supplier?.phone_other) && (
                  <div>{[purchase.supplier?.phone, purchase.supplier?.phone_other].filter(Boolean).join(" / ")}</div>
                )}
                {purchase.supplier?.email && <div className="text-muted-foreground">{purchase.supplier.email}</div>}
                {purchase.supplier?.address && (
                  <div className="whitespace-pre-line text-muted-foreground">{purchase.supplier.address}</div>
                )}
                {purchase.supplier?.city && <div className="text-muted-foreground">{purchase.supplier.city}</div>}
              </div>
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 font-semibold">Purchase</h3>
                <div><span className="text-muted-foreground">Date:</span> {formatDate(purchase.purchase_date)}</div>
                {purchase.supplier_reference && (
                  <div><span className="text-muted-foreground">Supplier bill no.:</span> <span className="font-mono">{purchase.supplier_reference}</span></div>
                )}
                {purchase.received_at && (
                  <div><span className="text-muted-foreground">Received:</span> {formatDateTime(purchase.received_at)}</div>
                )}
                {purchase.created_by && <div><span className="text-muted-foreground">By:</span> {purchase.created_by.name}</div>}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-muted-foreground">Payment:</span>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PAYMENT_STATUS_STYLES[purchase.payment_status] || ""}`}>
                    {purchase.payment_status_label}
                  </span>
                </div>
                {purchase.remarks && (
                  <div className="pt-1"><span className="text-muted-foreground">Remarks:</span> {purchase.remarks}</div>
                )}
              </div>
            </div>

            {/* Items */}
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">PRODUCT</th>
                    <th className="px-4 py-2 font-medium">UNIT COST</th>
                    <th className="px-4 py-2 font-medium">QTY</th>
                    <th className="px-4 py-2 font-medium text-right">TOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(purchase.items || []).map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-3">
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-border ${
                            item.raw_material_id ? "bg-amber-50 dark:bg-amber-900/20" : "bg-muted/40"
                          }`}>
                            {item.product_variant?.image_url ? (
                              <img src={item.product_variant.image_url} alt="" className="h-full w-full object-cover" />
                            ) : item.raw_material_id ? (
                              <Layers className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            ) : (
                              <Package className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                          <div>
                            <div className="font-medium">
                              {itemTitle(item)}
                              {item.raw_material_id && (
                                <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                                  Raw material
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground font-mono">{item.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        {formatMoney(item.unit_cost)}
                        {item.landed_cost !== null && Number(item.landed_cost) !== Number(item.unit_cost) && (
                          <div
                            className="text-xs text-muted-foreground"
                            title="Unit cost after the discount and delivery fee are shared out. This is what goes into the average cost."
                          >
                            Landed {formatMoney(item.landed_cost)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        {formatQty(item.quantity)}{item.raw_material?.unit ? ` ${item.raw_material.unit}` : ""}
                      </td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">{formatMoney(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="ml-auto max-w-xs space-y-1 border-t border-border p-4 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Items total</span><span>{formatMoney(purchase.subtotal)}</span></div>
                {Number(purchase.discount) > 0 && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Discount{purchase.discount_type === DISCOUNT_TYPE_PERCENTAGE ? ` (${Number(purchase.discount_value)}%)` : ""}</span><span>- {formatMoney(purchase.discount)}</span></div>
                )}
                <div className="flex justify-between"><span className="text-muted-foreground">Delivery charges</span><span>{formatMoney(purchase.delivery_fee)}</span></div>
                <div className="flex justify-between border-t border-border pt-1 font-semibold"><span>Total</span><span>{formatMoney(purchase.total)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Paid</span><span>{formatMoney(purchase.paid_amount)}</span></div>
                <div className="flex justify-between font-medium"><span>Balance due</span><span>{formatMoney(balance)}</span></div>
              </div>
            </div>

            {/* Scanned supplier invoice */}
            <PurchaseAttachments purchaseId={purchase.id} attachments={purchase.attachments || []} onChanged={refresh} />

            {/* Payments */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Payments to Supplier</h3>
                {canTakePayment && (
                  <PermissionGuard requires="create purchase payment">
                    <Button size="sm" variant="outline" onClick={() => setAddingPayment(true)}>
                      <Plus className="mr-1.5 h-4 w-4" /> Add Payment
                    </Button>
                  </PermissionGuard>
                )}
              </div>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm text-left">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Date</th>
                      <th className="px-4 py-2 font-medium">Method</th>
                      <th className="px-4 py-2 font-medium">Reference</th>
                      <th className="px-4 py-2 font-medium">Description</th>
                      <th className="px-4 py-2 font-medium text-right">Amount</th>
                      <th className="px-2 py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(purchase.payments || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-4 text-center text-muted-foreground">
                          {PURCHASE_PAYABLE_STATUSES.includes(purchase.status) || hasPayments
                            ? "No payments yet."
                            : "Mark the purchase ordered or received to record payments."}
                        </td>
                      </tr>
                    ) : (
                      (purchase.payments || []).map((payment) => (
                        <tr key={payment.id}>
                          <td className="px-4 py-2 whitespace-nowrap">
                            {formatDate(payment.paid_at)}
                            {payment.created_by && (
                              <div className="text-xs text-muted-foreground">by {payment.created_by.name}</div>
                            )}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">{payment.payment_method_label}</td>
                          <td className="px-4 py-2 font-mono text-xs">{payment.reference || <span className="font-sans text-muted-foreground">-</span>}</td>
                          <td className="px-4 py-2 text-muted-foreground">{payment.description || "-"}</td>
                          <td className="px-4 py-2 text-right whitespace-nowrap font-medium">{formatMoney(payment.amount)}</td>
                          <td className="px-2 py-2 text-right whitespace-nowrap">
                            <PermissionGuard requires="delete purchase payment">
                              {confirmDeletePaymentId === payment.id ? (
                                <span className="inline-flex items-center gap-1">
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    className="h-7 px-2"
                                    onClick={() => deletePayment(payment.id)}
                                    disabled={deletingPayment}
                                  >
                                    {deletingPayment ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete"}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2"
                                    onClick={() => setConfirmDeletePaymentId(null)}
                                    disabled={deletingPayment}
                                  >
                                    Keep
                                  </Button>
                                </span>
                              ) : (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-red-500 hover:text-red-600"
                                  title="Delete payment"
                                  onClick={() => setConfirmDeletePaymentId(payment.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </PermissionGuard>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
      {purchase && (
        <AddPaymentDialog
          open={addingPayment}
          onOpenChange={setAddingPayment}
          paymentsUrl={`/purchases/${purchase.id}/payments`}
          documentLabel={`Purchase ${purchase.code}`}
          balance={balance}
          onSaved={refresh}
        />
      )}
    </Dialog>
  );
}
