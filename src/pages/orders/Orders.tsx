import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Search, Plus, Loader2, Eye, Pencil, Trash2, X, Building2, Truck, Store, Banknote, Printer, Paperclip } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import WhatsAppLink from "@/components/WhatsAppLink";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney, selectClass } from "@/pages/catalogue/catalogue";
import OrderDetailsDialog from "./OrderDetailsDialog";
import AddPaymentDialog from "./AddPaymentDialog";
import InvoiceButton from "@/pages/invoices/InvoiceButton";
import QuotationLink from "@/pages/quotations/QuotationLink";
import {
  DELETABLE_STATUSES,
  DELIVERY_METHODS,
  DELIVERY_METHOD_STYLES,
  COURIER_BOOKABLE_STATUSES,
  DELIVERY_METHOD_PICKUP,
  canEditOrder,
  ORDER_STATUSES,
  ORDER_STATUS_STYLES,
  Order,
  PAYMENT_CLOSED_STATUSES,
  paymentsLockedByCourier,
  PAYMENT_METHOD_COD,
  PAYMENT_METHODS,
  PAYMENT_STATUS_STYLES,
  dueLabel,
  formatDate,
  formatDateTime,
  isOrderCollectionDue,
  LABELS_MAX_PER_PRINT,
  printOrderLabels,
} from "./orders";

export default function Orders() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  const navigate = useNavigate();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [deliveryFilter, setDeliveryFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Dialog states
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);

  // Ids of the orders ticked for printing labels, kept across pages and filters
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    setSelected(new Set());
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId) {
      setOrders([]);
      setLoading(false);
      return;
    }
    fetchOrders({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, statusFilter, paymentFilter, deliveryFilter, dateFrom, dateTo]);

  const fetchOrders = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (statusFilter) params.status = statusFilter;
      if (paymentFilter) params.payment_method = paymentFilter;
      if (deliveryFilter) params.delivery_method = deliveryFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/orders", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setOrders(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setOrders(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch orders", err);
      toast.error(errorMessage(err, "Failed to load orders"));
    } finally {
      setLoading(false);
    }
  };

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - 1 && i <= currentPage + 1)) {
        pages.push(i);
      } else if (i === currentPage - 2 || i === currentPage + 2) {
        pages.push("...");
      }
    }
    return pages.filter((p, index, arr) => arr.indexOf(p) === index);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchOrders({ page: 1, per_page: perPage });
  };

  const hasFilters = search || paymentFilter || deliveryFilter || dateFrom || dateTo;

  const handleClearSearch = () => {
    setSearch("");
    setPaymentFilter("");
    setDeliveryFilter("");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    if (!paymentFilter && !deliveryFilter && !dateFrom && !dateTo) fetchOrders({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchOrders({ page: currentPage, per_page: perPage });

  // What is still due on an order, for the Add Payment action
  const balanceOf = (order: Order) =>
    Math.max(0, Math.round((Number(order.total) - Number(order.paid_amount)) * 100) / 100);
  const canTakePayment = (order: Order) => !PAYMENT_CLOSED_STATUSES.includes(order.status) && balanceOf(order) > 0;

  const openEdit = (orderId: number) => navigate(`/orders/${orderId}/edit`);

  const toggleSelected = (orderList: Order[], checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      orderList.forEach((order) => (checked ? next.add(order.id) : next.delete(order.id)));
      return next;
    });
  };

  const pageSelected = orders.length > 0 && orders.every((order) => selected.has(order.id));
  const tooManySelected = selected.size > LABELS_MAX_PER_PRINT;

  const handlePrintLabels = async () => {
    setPrinting(true);
    const error = await printOrderLabels([...selected]);
    if (error) toast.error(error);
    setPrinting(false);
  };

  const handleDeleteSubmit = async () => {
    if (!orderToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/orders/${orderToDelete.id}`);
      toast.success("Order deleted successfully");
      toggleSelected([orderToDelete], false);
      setIsDeleteOpen(false);
      setOrderToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete order", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete order"));
    } finally {
      setSubmitLoading(false);
    }
  };

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Orders</h1>
        <p className="text-sm text-muted-foreground">Take orders, track them to delivery and keep stock in step.</p>
      </div>
      {tenantId && (
        <PermissionGuard requires="create order">
          <Button
            onClick={() => navigate("/orders/create")}
            className="shadow-[var(--shadow-elegant)]"
          >
            <Plus className="mr-1.5 h-4 w-4" /> New Order
          </Button>
        </PermissionGuard>
      )}
    </div>
  );

  if (!tenantId) {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-12 text-center text-muted-foreground">
          <Building2 className="h-8 w-8" />
          <p>Select a tenant from the header to view and manage its orders.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        {/* Status tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-border px-4 pt-3">
          {[["", "All"], ...Object.entries(ORDER_STATUSES)].map(([value, label]) => (
            <button
              key={value || "all"}
              type="button"
              onClick={() => { setStatusFilter(value); setCurrentPage(1); }}
              className={`whitespace-nowrap border-b-2 px-3 pb-2 text-sm font-medium transition-colors ${
                statusFilter === value
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-4 border-b border-border bg-muted/20">
          <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <Label htmlFor="filter-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Order Code, Waybill, Customer or Phone
              </Label>
              <Input
                id="filter-search"
                placeholder="Filter by order code, waybill, customer or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-delivery" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Delivery
              </Label>
              <select
                id="filter-delivery"
                value={deliveryFilter}
                onChange={(e) => { setDeliveryFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All Deliveries</option>
                {Object.entries(DELIVERY_METHODS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-payment" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Payment
              </Label>
              <select
                id="filter-payment"
                value={paymentFilter}
                onChange={(e) => { setPaymentFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All Payments</option>
                {Object.entries(PAYMENT_METHODS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-date-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                From
              </Label>
              <Input
                id="filter-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }}
              />
            </div>

            <div className="space-y-1.5 min-w-[150px]">
              <Label htmlFor="filter-date-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                To
              </Label>
              <Input
                id="filter-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }}
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" className="shadow-[var(--shadow-elegant)]">
                <Search className="mr-1.5 h-4 w-4" /> Search
              </Button>
              {hasFilters && (
                <Button type="button" variant="destructive" onClick={handleClearSearch}>
                  <X className="mr-1.5 h-4 w-4" /> Clear
                </Button>
              )}
            </div>
          </form>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-primary/5 px-4 py-2.5">
            <p className="text-sm">
              <span className="font-semibold">{selected.size}</span> {selected.size === 1 ? "order" : "orders"} selected
              {tooManySelected ? (
                <span className="text-red-600 dark:text-red-400"> · up to {LABELS_MAX_PER_PRINT} can be printed at once</span>
              ) : (
                <span className="text-muted-foreground"> · tick orders on any page to add them</span>
              )}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelected(new Set())} disabled={printing}>
                <X className="mr-1.5 h-4 w-4" /> Clear
              </Button>
              <Button size="sm" onClick={handlePrintLabels} disabled={printing || tooManySelected}>
                {printing ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Printer className="mr-1.5 h-4 w-4" />
                )}
                Print Labels
              </Button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      checked={pageSelected}
                      onCheckedChange={(checked) => toggleSelected(orders, checked === true)}
                      disabled={loading || orders.length === 0}
                      aria-label="Select all orders on this page"
                    />
                    #
                  </div>
                </th>
                <th className="px-6 py-3 font-medium">ORDER</th>
                <th className="px-6 py-3 font-medium">CUSTOMER</th>
                <th className="px-6 py-3 font-medium">DELIVERY</th>
                <th className="px-6 py-3 font-medium">ITEMS</th>
                <th className="px-6 py-3 font-medium">TOTAL</th>
                <th className="px-6 py-3 font-medium">PAYMENT</th>
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-8 text-center text-muted-foreground">
                    No orders found.
                  </td>
                </tr>
              ) : (
                orders.map((order, index) => {
                  // Still being prepared and collected (or delivered) within 3 days
                  const collectionDue = isOrderCollectionDue(order);
                  return (
                    <tr
                      key={order.id}
                      className={`transition-colors ${
                        collectionDue
                          ? "bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/60"
                          : selected.has(order.id) ? "bg-primary/5" : "hover:bg-muted/30"
                      }`}
                    >
                      <td className="px-6 py-4 text-muted-foreground align-middle">
                        <div className="flex items-center gap-3">
                          <Checkbox
                            checked={selected.has(order.id)}
                            onCheckedChange={(checked) => toggleSelected([order], checked === true)}
                            aria-label={`Select order ${order.code}`}
                          />
                          {(currentPage - 1) * perPage + index + 1}
                        </div>
                      </td>
                      <td className="px-6 py-4 align-middle">
                        <button
                          type="button"
                          className="font-mono text-xs font-medium text-primary hover:underline"
                          onClick={() => setViewingId(order.id)}
                        >
                          {order.code}
                        </button>
                        {(order.attachments_count ?? 0) > 0 && (
                          <span
                            className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-muted-foreground"
                            title={`${order.attachments_count} ${order.attachments_count === 1 ? "artwork" : "artworks"}`}
                          >
                            <Paperclip className="h-3 w-3" />
                            {order.attachments_count}
                          </span>
                        )}
                        <div className="text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(order.created_at)}</div>
                        {order.quotation && (
                          <div className="text-xs text-muted-foreground whitespace-nowrap">
                            from <QuotationLink quotation={order.quotation} />
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 align-middle">
                        <div className="font-medium">{order.recipient_name}</div>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          {order.recipient_phone}
                          <WhatsAppLink phone={order.recipient_phone} />
                          {order.city ? ` · ${order.city}` : ""}
                        </div>
                      </td>
                      <td className="px-6 py-4 align-middle">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${DELIVERY_METHOD_STYLES[order.delivery_method] || ""}`}
                          >
                            {order.delivery_method === DELIVERY_METHOD_PICKUP ? (
                              <Store className="h-3 w-3" />
                            ) : (
                              <Truck className="h-3 w-3" />
                            )}
                            {order.delivery_method_label || DELIVERY_METHODS[order.delivery_method]}
                          </span>
                          {order.delivery_method !== DELIVERY_METHOD_PICKUP && (
                            order.courier_waybill ? (
                              <span className="font-mono text-xs text-muted-foreground" title="Courier waybill">
                                {order.courier_waybill}
                              </span>
                            ) : COURIER_BOOKABLE_STATUSES.includes(order.status) ? (
                              <span className="text-xs text-amber-600 dark:text-amber-400">Not booked</span>
                            ) : null
                          )}
                          {order.delivery_date && (
                            <span
                              className={`whitespace-nowrap text-xs ${collectionDue ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground"}`}
                              title={order.delivery_method === DELIVERY_METHOD_PICKUP ? "Collection date" : "Delivery date"}
                            >
                              {order.delivery_method === DELIVERY_METHOD_PICKUP ? "Collect" : "Deliver"} {formatDate(order.delivery_date)}
                              {collectionDue && ` · ${dueLabel(order.delivery_date)}`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 align-middle">{order.items_count ?? "-"}</td>
                      <td className="px-6 py-4 align-middle whitespace-nowrap font-medium">{formatMoney(order.total)}</td>
                      <td className="px-6 py-4 align-middle">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${PAYMENT_STATUS_STYLES[order.payment_status] || ""}`}>
                            {order.payment_status_label}
                          </span>
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            {order.payment_method === PAYMENT_METHOD_COD
                              ? `COD ${formatMoney(order.cod_amount)}`
                              : order.payment_method_label}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 align-middle">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${ORDER_STATUS_STYLES[order.status] || ""}`}>
                          {order.status_label}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right align-middle">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground border border-border rounded-lg transition-colors"
                            onClick={() => setViewingId(order.id)}
                            title="View Order"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <InvoiceButton order={order} onGenerated={refetch} />
                          {canTakePayment(order) && (
                            <PermissionGuard requires="create order payment">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-900/30 border border-border hover:border-green-200 dark:hover:border-green-800 rounded-lg transition-colors"
                                onClick={() => setPayingOrder(order)}
                                disabled={paymentsLockedByCourier(order)}
                                title={paymentsLockedByCourier(order) ? "Payments can't be changed after the courier booking" : "Add Payment"}
                              >
                                <Banknote className="h-4 w-4" />
                              </Button>
                            </PermissionGuard>
                          )}
                          {canEditOrder(order) && (
                            <PermissionGuard requires="edit order">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                                onClick={() => openEdit(order.id)}
                                title="Edit Order"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            </PermissionGuard>
                          )}
                          {DELETABLE_STATUSES.includes(order.status) && (
                            <PermissionGuard requires="delete order">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                                onClick={() => {
                                  setOrderToDelete(order);
                                  setIsDeleteOpen(true);
                                }}
                                title="Delete Order"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </PermissionGuard>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-muted/10">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Rows per page:</span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="h-8 rounded-md border border-input bg-background px-2 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value={10}>10</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              Page {currentPage} of {totalPages || 1} ({totalRecords} total)
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1 || loading}
              >
                &lt;
              </Button>
              {getPageNumbers().map((p, idx) => (
                p === "..." ? (
                  <span key={`ellipsis-${idx}`} className="px-1 text-muted-foreground">...</span>
                ) : (
                  <Button
                    key={`page-${p}`}
                    variant={currentPage === p ? "default" : "outline"}
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setCurrentPage(p as number)}
                    disabled={loading || currentPage === p}
                  >
                    {p}
                  </Button>
                )
              ))}
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
              >
                &gt;
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <OrderDetailsDialog
        open={viewingId !== null}
        onOpenChange={(open) => !open && setViewingId(null)}
        orderId={viewingId}
        onEdit={openEdit}
        onChanged={refetch}
      />

      {payingOrder && (
        <AddPaymentDialog
          open={payingOrder !== null}
          onOpenChange={(open) => !open && setPayingOrder(null)}
          paymentsUrl={`/orders/${payingOrder.id}/payments`}
          documentLabel={`Order ${payingOrder.code}`}
          balance={balanceOf(payingOrder)}
          onSaved={refetch}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Order</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete order <strong>{orderToDelete?.code}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteSubmit();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={submitLoading}
            >
              {submitLoading ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Deleting...
                </>
              ) : (
                "Delete"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
