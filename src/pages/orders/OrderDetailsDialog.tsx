import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Package, Pencil, Plus, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import PermissionGuard from "@/components/PermissionGuard";
import { formatMoney, formatQty } from "@/pages/catalogue/catalogue";
import AddPaymentDialog from "./AddPaymentDialog";
import OrderAttachments from "./OrderAttachments";
import InvoiceButton from "@/pages/invoices/InvoiceButton";
import WhatsAppLink from "@/components/WhatsAppLink";
import QuotationLink from "@/pages/quotations/QuotationLink";
import OrderProductionSection from "@/pages/production/OrderProductionSection";
import OrderProfitSection from "@/pages/reports/OrderProfitSection";
import {
  canEditOrder,
  PAYMENT_CLOSED_STATUSES,
  paymentsLockedByCourier,
  ORDER_STATUSES,
  ORDER_STATUS_STYLES,
  Order,
  PAYMENT_METHOD_COD,
  PAYMENT_STATUS_STYLES,
  STATUS_CANCELLED,
  STATUS_CONFIRMED,
  STATUS_DELIVERED,
  STATUS_DISPATCHED,
  STATUS_IN_PRODUCTION,
  STATUS_READY_TO_DISPATCH,
  STATUS_RETURNED,
  COURIER_BOOKABLE_STATUSES,
  COURIER_BOOKING_REQUIRED_STATUSES,
  DELIVERY_METHOD_PICKUP,
  STOCK_HOLDING_STATUSES,
  DISCOUNT_TYPE_PERCENTAGE,
  formatDate,
  transitionsFor,
  formatDateTime,
  itemTitle,
} from "./orders";
import { ItemCustomizationList, PdfLayoutToggle } from "@/pages/customizations/CustomizationDisplay";

interface OrderDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: number | null;
  onEdit: (orderId: number) => void;
  onChanged: () => void;
}

const ACTION_LABELS: Record<number, string> = {
  [STATUS_CONFIRMED]: "Confirm",
  [STATUS_IN_PRODUCTION]: "Start Production",
  [STATUS_READY_TO_DISPATCH]: "Mark Ready to Dispatch",
  [STATUS_DISPATCHED]: "Mark Dispatched",
  [STATUS_DELIVERED]: "Mark Delivered",
  [STATUS_CANCELLED]: "Cancel Order",
  [STATUS_RETURNED]: "Mark Returned",
};

// A collected order is "collected" rather than "delivered"
const isCollected = (deliveryMethod: number, status: number) =>
  deliveryMethod === DELIVERY_METHOD_PICKUP && status === STATUS_DELIVERED;

const actionLabel = (deliveryMethod: number, status: number) =>
  isCollected(deliveryMethod, status) ? "Mark Collected" : ACTION_LABELS[status];

// What a move to the target status does to stock, shown before the user confirms
function stockNote(fromStatus: number, toStatus: number): string | null {
  const held = STOCK_HOLDING_STATUSES.includes(fromStatus);
  const holds = STOCK_HOLDING_STATUSES.includes(toStatus);
  if (!held && holds) return "The items will be taken out of stock.";
  if (held && !holds) return "The items will be put back into stock.";
  return null;
}

export default function OrderDetailsDialog({ open, onOpenChange, orderId, onEdit, onChanged }: OrderDetailsDialogProps) {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [targetStatus, setTargetStatus] = useState<number | null>(null);
  const [remarks, setRemarks] = useState("");
  const [statusSaving, setStatusSaving] = useState(false);
  const [booking, setBooking] = useState(false);
  const [addingPayment, setAddingPayment] = useState(false);
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<number | null>(null);
  const [deletingPayment, setDeletingPayment] = useState(false);

  const fetchOrder = async (id: number) => {
    try {
      setLoading(true);
      const res = await api.get(`/orders/${id}`);
      setOrder(res.data?.data);
    } catch (err) {
      console.error("Failed to load order", err);
      toast.error(errorMessage(err, "Failed to load order"));
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setTargetStatus(null);
    setRemarks("");
    setConfirmDeletePaymentId(null);
    if (open && orderId) fetchOrder(orderId);
    else setOrder(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId]);

  const handleStatusChange = async () => {
    if (!order || targetStatus === null) return;
    try {
      setStatusSaving(true);
      await api.put(`/orders/${order.id}/status`, { status: targetStatus, remarks: remarks.trim() || null });
      toast.success(`Order ${ORDER_STATUSES[targetStatus].toLowerCase()}`);
      setTargetStatus(null);
      setRemarks("");
      fetchOrder(order.id);
      onChanged();
    } catch (err) {
      console.error("Failed to update order status", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to update order status"));
    } finally {
      setStatusSaving(false);
    }
  };

  const paymentSaved = () => {
    if (!order) return;
    fetchOrder(order.id);
    onChanged();
  };

  const deletePayment = async (paymentId: number) => {
    if (!order) return;
    try {
      setDeletingPayment(true);
      await api.delete(`/orders/${order.id}/payments/${paymentId}`);
      toast.success("Payment deleted");
      setConfirmDeletePaymentId(null);
      paymentSaved();
    } catch (err) {
      console.error("Failed to delete the payment", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete the payment"));
    } finally {
      setDeletingPayment(false);
    }
  };

  const bookCourier = async () => {
    if (!order) return;
    try {
      setBooking(true);
      const res = await api.post(`/orders/${order.id}/book-courier`);
      toast.success(`Booked with ${order.delivery_method_label}. Waybill ${res.data?.data?.courier_waybill}`);
      fetchOrder(order.id);
      onChanged();
    } catch (err) {
      console.error("Failed to book the courier", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to book the courier"));
    } finally {
      setBooking(false);
    }
  };

  const nextStatuses = order ? transitionsFor(order.status, order.delivery_method) : [];
  const balance = order ? Math.max(0, Math.round((Number(order.total) - Number(order.paid_amount)) * 100) / 100) : 0;
  const paymentsLocked = order ? paymentsLockedByCourier(order) : false;
  const canTakePayment = order ? !PAYMENT_CLOSED_STATUSES.includes(order.status) && balance > 0 : false;
  const isCourierOrder = order ? order.delivery_method !== DELIVERY_METHOD_PICKUP : false;
  // A courier order must be booked before it can be marked ready to dispatch or later
  const needsBooking = (status: number) =>
    isCourierOrder && !order?.courier_waybill && COURIER_BOOKING_REQUIRED_STATUSES.includes(status);
  const blockedStatus = nextStatuses.find(needsBooking);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-3">
            {order ? `Order ${order.code}` : "Order"}
            {order && (
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${ORDER_STATUS_STYLES[order.status] || ""}`}>
                {order.status_label}
              </span>
            )}
            {order?.quotation && (
              <span className="text-xs font-normal text-muted-foreground">
                from quotation <QuotationLink quotation={order.quotation} />
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        {loading || !order ? (
          <div className="py-16 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          </div>
        ) : (
          <div className="space-y-6 pt-2">
            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2">
                <PermissionGuard requires="update order status">
                  {nextStatuses.map((status) => (
                    <Button
                      key={status}
                      size="sm"
                      variant={status === STATUS_CANCELLED || status === STATUS_RETURNED ? "outline" : "default"}
                      className={status === STATUS_CANCELLED || status === STATUS_RETURNED ? "text-red-600 hover:text-red-700" : ""}
                      onClick={() => { setTargetStatus(status); setRemarks(""); }}
                      disabled={statusSaving || needsBooking(status)}
                      title={needsBooking(status) ? `Book with ${order.delivery_method_label} first` : undefined}
                    >
                      {actionLabel(order.delivery_method, status)}
                    </Button>
                  ))}
                </PermissionGuard>
                {blockedStatus !== undefined && (
                  <span className="text-xs text-amber-600 dark:text-amber-400">
                    Book with {order.delivery_method_label} before marking it {ORDER_STATUSES[blockedStatus].toLowerCase()}.
                  </span>
                )}
                {canEditOrder(order) && (
                  <PermissionGuard requires="edit order">
                    <Button size="sm" variant="outline" onClick={() => onEdit(order.id)}>
                      <Pencil className="mr-1.5 h-4 w-4" /> Edit
                    </Button>
                  </PermissionGuard>
                )}
                <InvoiceButton
                  order={order}
                  variant="button"
                  onGenerated={() => {
                    fetchOrder(order.id);
                    onChanged();
                  }}
                />
                {(order.items || []).some((item) => (item.customizations || []).length > 0) && (
                  <PermissionGuard requires="view invoice">
                    <PdfLayoutToggle />
                  </PermissionGuard>
                )}
              </div>

            {targetStatus !== null && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                <p className="text-sm font-medium">
                  Mark this order as{" "}
                  <strong>
                    {isCollected(order.delivery_method, targetStatus) ? "collected" : ORDER_STATUSES[targetStatus].toLowerCase()}
                  </strong>?
                  {stockNote(order.status, targetStatus) && (
                    <span className="ml-1 font-normal text-muted-foreground">{stockNote(order.status, targetStatus)}</span>
                  )}
                </p>
                <div className="space-y-2">
                  <Label htmlFor="status-remarks">Remarks</Label>
                  <Textarea
                    id="status-remarks"
                    rows={2}
                    placeholder={targetStatus === STATUS_CANCELLED ? "Why was it cancelled?" : "Optional"}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setTargetStatus(null)} disabled={statusSaving}>
                    Back
                  </Button>
                  <Button size="sm" onClick={handleStatusChange} disabled={statusSaving}>
                    {statusSaving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    {actionLabel(order.delivery_method, targetStatus)}
                  </Button>
                </div>
              </div>
            )}

            {/* Customer and delivery */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 flex items-center justify-between gap-2 font-semibold">
                  {order.delivery_method === DELIVERY_METHOD_PICKUP ? "Collected By" : "Deliver To"}
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                    {order.delivery_method_label}
                  </span>
                </h3>
                <div className="font-medium">{order.recipient_name}</div>
                <div className="flex flex-wrap items-center gap-1">
                  {order.recipient_phone}
                  <WhatsAppLink phone={order.recipient_phone} />
                  {order.recipient_phone_other && (
                    <>
                      <span className="text-muted-foreground">/ {order.recipient_phone_other}</span>
                      <WhatsAppLink phone={order.recipient_phone_other} />
                    </>
                  )}
                </div>
                {order.delivery_address && (
                  <div className="whitespace-pre-line text-muted-foreground">{order.delivery_address}</div>
                )}
                {order.city && <div className="text-muted-foreground">{order.city}</div>}
                {order.package_weight && (
                  <div className="pt-1"><span className="text-muted-foreground">Package weight:</span> {formatQty(order.package_weight)} kg</div>
                )}
                {isCourierOrder && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/30 px-3 py-2">
                    {order.courier_waybill ? (
                      <div>
                        <span className="text-muted-foreground">Waybill:</span>{" "}
                        <span className="font-mono font-medium">{order.courier_waybill}</span>
                        {order.courier_booked_at && (
                          <div className="text-xs text-muted-foreground">Booked {formatDateTime(order.courier_booked_at)}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">Not booked with the courier yet.</span>
                    )}
                    {!order.courier_waybill && COURIER_BOOKABLE_STATUSES.includes(order.status) && (
                      <PermissionGuard requires="update order status">
                        <Button size="sm" variant="outline" onClick={bookCourier} disabled={booking}>
                          {booking ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Truck className="mr-1.5 h-4 w-4" />}
                          Book with {order.delivery_method_label}
                        </Button>
                      </PermissionGuard>
                    )}
                  </div>
                )}
                {order.delivery_date && (
                  <div className="pt-1">
                    <span className="text-muted-foreground">
                      {order.delivery_method === DELIVERY_METHOD_PICKUP ? "Collect on:" : "Deliver on:"}
                    </span>{" "}
                    {formatDate(order.delivery_date)}
                  </div>
                )}
              </div>
              <div className="space-y-1 rounded-lg border border-border p-4">
                <h3 className="mb-2 font-semibold">Order</h3>
                <div>
                  <span className="text-muted-foreground">Customer:</span> {order.customer?.name}{" "}
                  <span className="font-mono text-xs text-muted-foreground">{order.customer?.code}</span>
                </div>
                <div><span className="text-muted-foreground">Placed:</span> {formatDateTime(order.created_at)}</div>
                {order.created_by && <div><span className="text-muted-foreground">By:</span> {order.created_by.name}</div>}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-muted-foreground">Payment:</span> {order.payment_method_label}
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PAYMENT_STATUS_STYLES[order.payment_status] || ""}`}>
                    {order.payment_status_label}
                  </span>
                </div>
                {order.remarks && (
                  <div className="pt-1"><span className="text-muted-foreground">Remarks:</span> {order.remarks}</div>
                )}
              </div>
            </div>

            {/* Items */}
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm text-left">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">PRODUCT</th>
                    <th className="px-4 py-2 font-medium">PRICE</th>
                    <th className="px-4 py-2 font-medium">QTY</th>
                    <th className="px-4 py-2 font-medium">DISCOUNT</th>
                    <th className="px-4 py-2 font-medium text-right">TOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(order.items || []).map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-muted/40">
                            {item.product_variant?.image_url ? (
                              <img src={item.product_variant.image_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Package className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                          <div>
                            <div className="font-medium">{itemTitle(item)}</div>
                            <div className="text-xs text-muted-foreground font-mono">{item.sku}</div>
                            {item.remarks && <div className="text-xs text-muted-foreground">{item.remarks}</div>}
                            <ItemCustomizationList lines={item.customizations} />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        {formatMoney(item.unit_price)}
                        <div className="text-xs text-muted-foreground">{item.price_type_label}</div>
                      </td>
                      <td className="px-4 py-2">{formatQty(item.quantity)}</td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        {Number(item.discount) > 0 ? (
                          <>
                            - {formatMoney(item.discount)}
                            {item.discount_type === DISCOUNT_TYPE_PERCENTAGE && (
                              <div className="text-xs text-muted-foreground">{Number(item.discount_value)}%</div>
                            )}
                          </>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">{formatMoney(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="ml-auto max-w-xs space-y-1 border-t border-border p-4 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Items total</span><span>{formatMoney(order.subtotal)}</span></div>
                {Number(order.discount) > 0 && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Discount{order.discount_type === DISCOUNT_TYPE_PERCENTAGE ? ` (${Number(order.discount_value)}%)` : ""}</span><span>- {formatMoney(order.discount)}</span></div>
                )}
                <div className="flex justify-between"><span className="text-muted-foreground">Delivery fee</span><span>{formatMoney(order.delivery_fee)}</span></div>
                <div className="flex justify-between border-t border-border pt-1 font-semibold"><span>Total</span><span>{formatMoney(order.total)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Paid</span><span>{formatMoney(order.paid_amount)}</span></div>
                {order.payment_method === PAYMENT_METHOD_COD ? (
                  <div className="flex justify-between font-medium"><span>To collect</span><span>{formatMoney(order.cod_amount)}</span></div>
                ) : (
                  <div className="flex justify-between font-medium"><span>Balance due</span><span>{formatMoney(balance)}</span></div>
                )}
              </div>
            </div>

            {/* Profit (view profit report only) */}
            <OrderProfitSection orderId={order.id} version={`${order.status}-${order.total}`} />

            {/* Production (made to order) */}
            <OrderProductionSection order={order} onChanged={paymentSaved} />

            {/* Customer artworks */}
            <OrderAttachments orderId={order.id} attachments={order.attachments || []} onChanged={paymentSaved} />

            {/* Payments */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Payments</h3>
                {canTakePayment && (
                  <PermissionGuard requires="create order payment">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAddingPayment(true)}
                      disabled={paymentsLocked}
                      title={paymentsLocked ? "Payments can't be changed after the courier booking" : undefined}
                    >
                      <Plus className="mr-1.5 h-4 w-4" /> Add Payment
                    </Button>
                  </PermissionGuard>
                )}
              </div>
              {paymentsLocked && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Booked with {order.delivery_method_label} to collect Rs. {formatMoney(order.cod_amount)} on delivery, so payments can&apos;t be added or deleted.
                </p>
              )}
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
                    {(order.payments || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-4 text-center text-muted-foreground">No payments yet.</td>
                      </tr>
                    ) : (
                      (order.payments || []).map((payment) => (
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
                            {!paymentsLocked && (
                              <PermissionGuard requires="delete order payment">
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
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* History */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">History</h3>
              <ol className="space-y-3 border-l border-border pl-4">
                {(order.status_histories || []).map((history) => (
                  <li key={history.id} className="relative text-sm">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                    <div>
                      <span className="font-medium">{history.to_status_label}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {formatDateTime(history.created_at)}
                        {history.created_by && ` · ${history.created_by.name}`}
                      </span>
                    </div>
                    {history.remarks && <div className="text-muted-foreground">{history.remarks}</div>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </DialogContent>
      {order && (
        <AddPaymentDialog
          open={addingPayment}
          onOpenChange={setAddingPayment}
          paymentsUrl={`/orders/${order.id}/payments`}
          documentLabel={`Order ${order.code}`}
          balance={balance}
          onSaved={paymentSaved}
        />
      )}
    </Dialog>
  );
}
