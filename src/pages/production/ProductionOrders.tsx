import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Search, Plus, Loader2, Pencil, Trash2, X, Building2, Eye, Factory, Package } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import PermissionGuard from "@/components/PermissionGuard";
import { usePermission } from "@/hooks/usePermission";
import { useAuth, getEffectiveTenantId } from "@/context/AuthContext";
import { errorMessage, fieldErrors } from "@/lib/apiErrors";
import { formatMoney, formatQty, selectClass, variantTitle } from "@/pages/catalogue/catalogue";
import { DELIVERY_METHOD_PICKUP, dueLabel, formatDate } from "@/pages/orders/orders";
import {
  PRODUCTION_DELETABLE_STATUSES,
  PRODUCTION_EDITABLE_STATUSES,
  PRODUCTION_MATERIALS_ISSUED_STATUSES,
  PRODUCTION_METHODS,
  PRODUCTION_STATUSES,
  PRODUCTION_STATUS_COMPLETED,
  PRODUCTION_STATUS_STYLES,
  ProductionOrder,
  isCollectionDue,
  stepSupplierNames,
} from "./production";
import ProductionDetailsDialog from "./ProductionDetailsDialog";

export default function ProductionOrders() {
  const { user: authUser } = useAuth();
  const tenantId = getEffectiveTenantId(authUser);
  // Costs are purchase information, so only those who can see purchases see them
  const canViewCost = usePermission("view purchase");

  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Add / edit and details
  const [detailsId, setDetailsId] = useState<number | null>(null);

  // Delete
  const [productionOrderToDelete, setProductionOrderToDelete] = useState<ProductionOrder | null>(null);

  useEffect(() => {
    if (!tenantId) {
      setProductionOrders([]);
      setLoading(false);
      return;
    }
    fetchProductionOrders({ page: currentPage, per_page: perPage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, perPage, tenantId, statusFilter, methodFilter, dateFrom, dateTo]);

  const fetchProductionOrders = async (filters: { search?: string; page?: number; per_page?: number }) => {
    try {
      setLoading(true);
      const params: Record<string, string | number> = {};
      const term = filters.search ?? search;
      if (term) params.search = term;
      if (statusFilter !== "") params.status = statusFilter;
      if (methodFilter !== "") params.method = methodFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (filters.page) params.page = filters.page;
      if (filters.per_page) params.per_page = filters.per_page;

      const res = await api.get("/production-orders", { params });
      const dataPayload = res.data?.data;

      if (dataPayload && Array.isArray(dataPayload.data) && typeof dataPayload.current_page !== "undefined") {
        setProductionOrders(dataPayload.data);
        setTotalPages(dataPayload.last_page || 1);
        setTotalRecords(dataPayload.total || 0);
      } else {
        setProductionOrders(dataPayload || []);
        setTotalPages(1);
        setTotalRecords((dataPayload || []).length);
      }
    } catch (err) {
      console.error("Failed to fetch production orders", err);
      toast.error(errorMessage(err, "Failed to load production orders"));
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
    fetchProductionOrders({ page: 1, per_page: perPage });
  };

  const hasFilters = search || statusFilter !== "" || methodFilter !== "" || dateFrom || dateTo;

  const handleClearSearch = () => {
    const onlySearch = statusFilter === "" && methodFilter === "" && !dateFrom && !dateTo;
    setSearch("");
    setStatusFilter("");
    setMethodFilter("");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    if (onlySearch) fetchProductionOrders({ search: "", page: 1, per_page: perPage });
  };

  const refetch = () => fetchProductionOrders({ page: currentPage, per_page: perPage });

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // The form is its own page; after saving it comes back with ?view=<id> to show the order
  const openForm = (productionOrderId: number | null) =>
    navigate(productionOrderId ? `/production/${productionOrderId}/edit` : "/production/create");

  useEffect(() => {
    const viewId = Number(searchParams.get("view"));
    if (!viewId) return;
    setDetailsId(viewId);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleDeleteSubmit = async () => {
    if (!productionOrderToDelete) return;

    try {
      setSubmitLoading(true);
      await api.delete(`/production-orders/${productionOrderToDelete.id}`);
      toast.success("Production order deleted successfully");
      setProductionOrderToDelete(null);
      refetch();
    } catch (err) {
      console.error("Failed to delete production order", err);
      toast.error(Object.values(fieldErrors(err))[0] || errorMessage(err, "Failed to delete production order"));
    } finally {
      setSubmitLoading(false);
    }
  };

  const columnCount = canViewCost ? 9 : 8;

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Production</h1>
        <p className="text-sm text-muted-foreground">Batches you make in-house: raw materials go out, finished products come in.</p>
      </div>
      {tenantId && (
        <PermissionGuard requires="create production order">
          <Button onClick={() => openForm(null)} className="shadow-[var(--shadow-elegant)]">
            <Plus className="mr-1.5 h-4 w-4" /> New Production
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
          <p>Select a tenant from the header to view and manage its production.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-0 shadow-[var(--shadow-soft)] overflow-hidden">
        <div className="p-4 border-b border-border bg-muted/20">
          <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-4">
            <div className="space-y-1.5 flex-1 min-w-[200px]">
              <Label htmlFor="filter-search" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Code, Product or Order
              </Label>
              <Input
                id="filter-search"
                placeholder="Filter by code, product, SKU or order..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 min-w-[160px]">
              <Label htmlFor="filter-status" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Status
              </Label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All</option>
                {Object.entries(PRODUCTION_STATUSES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 min-w-[140px]">
              <Label htmlFor="filter-method" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Made By
              </Label>
              <select
                id="filter-method"
                value={methodFilter}
                onChange={(e) => { setMethodFilter(e.target.value); setCurrentPage(1); }}
                className={`${selectClass} border-input`}
              >
                <option value="">All</option>
                {Object.entries(PRODUCTION_METHODS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-from" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Planned From
              </Label>
              <Input id="filter-from" type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setCurrentPage(1); }} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="filter-to" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                To
              </Label>
              <Input id="filter-to" type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setCurrentPage(1); }} />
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

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-6 py-3 font-medium">#</th>
                <th className="px-6 py-3 font-medium">CODE</th>
                <th className="px-6 py-3 font-medium">PRODUCT</th>
                <th className="px-6 py-3 font-medium text-right">QTY</th>
                <th className="px-6 py-3 font-medium">MADE BY</th>
                <th className="px-6 py-3 font-medium">FOR ORDER</th>
                {canViewCost && <th className="px-6 py-3 font-medium text-right">UNIT COST</th>}
                <th className="px-6 py-3 font-medium">STATUS</th>
                <th className="px-6 py-3 font-medium text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={columnCount} className="px-6 py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  </td>
                </tr>
              ) : productionOrders.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="px-6 py-8 text-center text-muted-foreground">
                    No production orders found.
                  </td>
                </tr>
              ) : (
                productionOrders.map((productionOrder, index) => {
                  const variant = productionOrder.product_variant;
                  const linkedOrder = productionOrder.order;
                  // Still being made and the customer collects it (or it must be delivered) within 3 days
                  const collectionDue = isCollectionDue(productionOrder);
                  return (
                    <tr
                      key={productionOrder.id}
                      className={`transition-colors ${
                        collectionDue
                          ? "bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/60"
                          : "hover:bg-muted/30"
                      }`}
                    >
                      <td className="px-6 py-4 text-muted-foreground align-middle">
                        {(currentPage - 1) * perPage + index + 1}
                      </td>
                      <td className="px-6 py-4 align-middle whitespace-nowrap">
                        <button
                          type="button"
                          className="font-mono font-medium text-primary hover:underline"
                          onClick={() => setDetailsId(productionOrder.id)}
                        >
                          {productionOrder.code}
                        </button>
                        <div className="text-xs text-muted-foreground">
                          {productionOrder.planned_date ? `Planned ${formatDate(productionOrder.planned_date)}` : "No date"}
                        </div>
                      </td>
                      <td className="px-6 py-4 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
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
                      </td>
                      <td className="px-6 py-4 align-middle text-right whitespace-nowrap font-medium">
                        {formatQty(productionOrder.quantity)} {variant?.product?.unit}
                        {PRODUCTION_MATERIALS_ISSUED_STATUSES.includes(productionOrder.status) && (
                          <div className="text-xs font-normal text-muted-foreground">{formatQty(productionOrder.received_quantity)} received</div>
                        )}
                      </td>
                      <td className="px-6 py-4 align-middle whitespace-nowrap">
                        {stepSupplierNames(productionOrder).length > 0 ? (
                          <div className="flex items-start gap-1.5">
                            <Factory className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-600 dark:text-purple-400" />
                            <span className="whitespace-normal">{stepSupplierNames(productionOrder).join(", ")}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">In-house</span>
                        )}
                      </td>
                      <td className="px-6 py-4 align-middle whitespace-nowrap">
                        {productionOrder.order ? (
                          <>
                            <div className="font-mono">{productionOrder.order.code}</div>
                            <div className="text-xs text-muted-foreground">{productionOrder.order.customer?.name}</div>
                            {linkedOrder?.delivery_date && (
                              <div
                                className={`text-xs ${collectionDue ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground"}`}
                                title={linkedOrder.delivery_method === DELIVERY_METHOD_PICKUP ? "Collection date" : "Delivery date"}
                              >
                                {linkedOrder.delivery_method === DELIVERY_METHOD_PICKUP ? "Collect" : "Deliver"}{" "}
                                {formatDate(linkedOrder.delivery_date)}
                                {collectionDue && ` · ${dueLabel(linkedOrder.delivery_date)}`}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-muted-foreground">For stock</span>
                        )}
                      </td>
                      {canViewCost && (
                        <td className="px-6 py-4 align-middle text-right whitespace-nowrap">
                          {productionOrder.status === PRODUCTION_STATUS_COMPLETED && productionOrder.unit_cost !== null ? (
                            <>
                              <div className="font-medium">{formatMoney(productionOrder.unit_cost)}</div>
                              <div className="text-xs text-muted-foreground">Total {formatMoney(productionOrder.total_cost)}</div>
                            </>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </td>
                      )}
                      <td className="px-6 py-4 align-middle">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${PRODUCTION_STATUS_STYLES[productionOrder.status] || ""}`}>
                          {productionOrder.status_label}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right align-middle">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-slate-600 hover:text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800 border border-border rounded-lg transition-colors"
                            onClick={() => setDetailsId(productionOrder.id)}
                            title="View"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {PRODUCTION_EDITABLE_STATUSES.includes(productionOrder.status) && (
                            <PermissionGuard requires="edit production order">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-border hover:border-blue-200 dark:hover:border-blue-800 rounded-lg transition-colors"
                                onClick={() => openForm(productionOrder.id)}
                                title="Edit"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            </PermissionGuard>
                          )}
                          {PRODUCTION_DELETABLE_STATUSES.includes(productionOrder.status) && (
                            <PermissionGuard requires="delete production order">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 border border-border hover:border-red-200 dark:hover:border-red-800 rounded-lg transition-colors"
                                onClick={() => setProductionOrderToDelete(productionOrder)}
                                title="Delete"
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

      <ProductionDetailsDialog
        open={detailsId !== null}
        onOpenChange={(open) => !open && setDetailsId(null)}
        productionOrderId={detailsId}
        onEdit={(id) => openForm(id)}
        onChanged={refetch}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={productionOrderToDelete !== null} onOpenChange={(open) => !open && setProductionOrderToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Production Order</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete production order <strong>{productionOrderToDelete?.code}</strong>?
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
